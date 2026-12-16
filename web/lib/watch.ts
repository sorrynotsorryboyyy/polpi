import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";

/** The page reports every BEAT_SECONDS; the server never credits more than MAX_CREDIT per report. */
export const BEAT_SECONDS = 5;
const MAX_CREDIT = 8;
/** Reports closer than this are ignored (a script hammering the API gains nothing). */
const MIN_GAP = 0.8;
/** A session stops counting after this long. */
const SESSION_HOURS = 3;
/** At most this many counted views per connection (IP) and campaign in 24 h. */
const MAX_VIEWS_PER_IP = 3;

export type WatchCampaign = {
  campaign_id: number;
  title: string;
  description: string;
  author: string | null;
  url: string;
  video_id: string;
  min_watch_seconds: number;
  platform: "youtube" | "twitch";
};

/** The video campaign behind a tracking code, or null (unknown code or not a video). */
export async function videoCampaign(code: string): Promise<WatchCampaign | null> {
  if (!/^[A-Za-z0-9]{6,16}$/.test(code)) return null;
  const pool = await db();
  try {
    const { rows } = await pool.query<WatchCampaign>(
      `SELECT c.id AS campaign_id, c.title, c.description, c.author, c.url, c.video_id, c.min_watch_seconds,
              COALESCE(c.platform, 'youtube') AS platform
       FROM campaign_links l JOIN campaigns c ON c.id = l.campaign_id
       WHERE l.code = $1 AND c.video_id IS NOT NULL`,
      [code]
    );
    return rows[0] ?? null;
  } catch {
    return null; // The bot's tables don't exist yet.
  }
}

/** Opening the watch page counts as a click on the ad, like /c/<code>. */
export async function recordVisit(code: string, visitor: string) {
  const pool = await db();
  await pool.query(`INSERT INTO clicks (code, visitor) VALUES ($1, $2)`, [code, visitor]).catch(() => {});
}

/** Starts measuring a visit once the visitor presses play. */
export async function startSession(campaign: WatchCampaign, code: string, visitor: string, ipHash: string) {
  const pool = await db();
  const id = randomBytes(18).toString("base64url");
  await pool.query(
    `INSERT INTO watch_sessions (id, code, campaign_id, visitor, ip_hash) VALUES ($1, $2, $3, $4, $5)`,
    [id, code, campaign.campaign_id, visitor, ipHash]
  );
  return id;
}

export type Beat = { position: number; visible: boolean };

/**
 * Seconds to credit for one report. The server's clock is the authority: the credit is at most
 * the real time elapsed since the last report, and at most how far the video actually moved.
 * Nothing is credited when the page was hidden, the video stood still, went back, or jumped ahead.
 */
export function creditFor(elapsed: number, lastPosition: number | null, beat: Beat) {
  if (lastPosition === null || !beat.visible) return 0;
  const window = Math.min(elapsed, MAX_CREDIT);
  const progress = beat.position - lastPosition;
  // Playing at up to 2x speed is fine; more than that is a jump ahead in the video.
  if (progress <= 0 || progress > window * 2.2 + 1) return 0;
  return Math.min(window, progress);
}

export type BeatResult = { watched: number; min: number; qualified: boolean };

/** Applies one report from the page. Returns null for an unknown or expired session. */
export async function beat(id: string, report: Beat): Promise<BeatResult | null> {
  const pool = await db();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{
      campaign_id: number;
      visitor: string;
      ip_hash: string;
      elapsed: number;
      expired: boolean;
      last_position: number | null;
      watched: number;
      qualified_at: Date | null;
      min: number;
    }>(
      `SELECT w.campaign_id, w.visitor, w.ip_hash, w.last_position, w.watched, w.qualified_at,
              EXTRACT(EPOCH FROM now() - w.last_beat_at)::float AS elapsed,
              w.started_at < now() - $2 * interval '1 hour' AS expired,
              c.min_watch_seconds AS min
       FROM watch_sessions w JOIN campaigns c ON c.id = w.campaign_id
       WHERE w.id = $1 FOR UPDATE OF w`,
      [id, SESSION_HOURS]
    );
    const s = rows[0];
    if (!s || s.expired) {
      await client.query("ROLLBACK");
      return null;
    }
    // The first report only sets the starting point, however soon it comes after the start.
    if (s.last_position !== null && s.elapsed < MIN_GAP) {
      await client.query("ROLLBACK");
      return { watched: Math.floor(s.watched), min: s.min, qualified: !!s.qualified_at };
    }

    const watched = s.watched + creditFor(s.elapsed, s.last_position, report);
    let qualified = !!s.qualified_at;
    let flag: string | null = null;
    if (!qualified && watched >= s.min) {
      qualified = true;
      // One counted view per visitor and campaign a day, and a few per connection: the others are kept but set aside.
      const { rows: seen } = await client.query<{ same_visitor: number; same_ip: number }>(
        `SELECT COUNT(*) FILTER (WHERE visitor = $2)::int AS same_visitor,
                COUNT(*) FILTER (WHERE ip_hash = $3)::int AS same_ip
         FROM watch_sessions
         WHERE campaign_id = $1 AND qualified_at > now() - interval '24 hours' AND flag IS NULL AND id <> $4`,
        [s.campaign_id, s.visitor, s.ip_hash, id]
      );
      if (seen[0].same_visitor > 0) flag = "duplicate";
      else if (seen[0].same_ip >= MAX_VIEWS_PER_IP) flag = "same-ip";
    }

    await client.query(
      `UPDATE watch_sessions
       SET last_beat_at = now(), last_position = $2, watched = $3,
           qualified_at = CASE WHEN $4::boolean AND qualified_at IS NULL THEN now() ELSE qualified_at END,
           flag = COALESCE(flag, $5)
       WHERE id = $1`,
      [id, report.position, watched, qualified, flag]
    );
    await client.query("COMMIT");
    // The page shows the same thanks either way: never tell a cheater which view was set aside.
    return { watched: Math.floor(watched), min: s.min, qualified };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Checks the Cloudflare Turnstile token that proves a human started the video. */
export async function verifyHuman(token: string, ip: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    // Not configured (local tests): allowed, but say so in the logs.
    console.warn("TURNSTILE_SECRET_KEY is not set: watch sessions are not protected against bots.");
    return true;
  }
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
