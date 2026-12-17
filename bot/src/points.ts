import { pool } from "./db.ts";
import type { Campaign } from "./store.ts";
import { videoFields } from "./video.ts";

/** Offered once, at a server's first /setup, so it can try /promouvoir right away. */
export const WELCOME_POINTS = 20;
/** Earned for each automatic post (not /publier, which is a test), by servers with at least MIN_MEMBERS members. */
export const POINTS_PER_POST = 1;
/** At most this many points from posts per server and per 24 hours, so a fast frequency can't farm points. */
export const DAILY_POINTS_CAP = 4;
/** Smaller servers earn nothing for posts (only for the audience they really bring), so empty servers can't farm points. */
export const MIN_MEMBERS = 30;
/** Audience points: per unique visitor sent to a campaign, and per qualified video view on top of it. */
export const POINTS_PER_VISITOR = 2;
export const POINTS_PER_VIEW = 3;
/** At most this many audience points per server and per 24 hours. */
export const DAILY_AUDIENCE_CAP = 20;
/** Smallest /promouvoir campaign: 1 point = 1 post on another server. */
export const MIN_PROMO_POINTS = 10;

export type PointReason = "welcome" | "post" | "audience" | "promo" | "refund" | "admin";
export type PointEvent = { delta: number; reason: PointReason; detail: string | null; created_at: Date };

export type PromoRequest = {
  id: number;
  guild_id: string;
  user_id: string;
  title: string;
  description: string;
  url: string;
  image_url: string | null;
  theme: string | null;
  points: number;
  status: "pending" | "approved" | "rejected";
  campaign_id: number | null;
  guild_name?: string | null;
  lang?: string;
};

export async function balance(guildId: string) {
  const { rows } = await pool.query<{ total: number }>(
    `SELECT COALESCE(SUM(delta), 0)::int AS total FROM point_events WHERE guild_id = $1`,
    [guildId]
  );
  return rows[0].total;
}

/** Balance, all points earned so far and the latest movements, for /points. */
export async function pointsSummary(guildId: string) {
  const { rows } = await pool.query<{ total: number; earned: number }>(
    `SELECT COALESCE(SUM(delta), 0)::int AS total,
            COALESCE(SUM(delta) FILTER (WHERE reason IN ('welcome', 'post', 'audience')), 0)::int AS earned
     FROM point_events WHERE guild_id = $1`,
    [guildId]
  );
  const { rows: recent } = await pool.query<PointEvent>(
    `SELECT delta, reason, detail, created_at FROM point_events WHERE guild_id = $1 ORDER BY id DESC LIMIT 6`,
    [guildId]
  );
  return { balance: rows[0].total, earned: rows[0].earned, recent };
}

/** Gives the welcome bonus if this server never had it. Returns the points given (0 if already given). */
export async function grantWelcome(guildId: string) {
  const { rowCount } = await pool.query(
    `INSERT INTO point_events (guild_id, delta, reason)
     SELECT $1, $2::int, 'welcome'
     WHERE NOT EXISTS (SELECT 1 FROM point_events WHERE guild_id = $1 AND reason = 'welcome')`,
    [guildId, WELCOME_POINTS]
  );
  return rowCount ? WELCOME_POINTS : 0;
}

/** Points for an automatic post, within the daily cap and for servers of MIN_MEMBERS or more. Returns the points given. */
export async function earnForPost(guildId: string, postId: number) {
  const { rowCount } = await pool.query(
    `INSERT INTO point_events (guild_id, delta, reason, ref_id)
     SELECT $1, $2::int, 'post', $3::int
     WHERE (SELECT COALESCE(SUM(delta), 0)::int FROM point_events
            WHERE guild_id = $1 AND reason = 'post' AND created_at > now() - interval '24 hours') + $2::int <= $4::int
       AND COALESCE((SELECT member_count FROM guilds WHERE guild_id = $1), 0) >= $5::int`,
    [guildId, POINTS_PER_POST, postId, DAILY_POINTS_CAP, MIN_MEMBERS]
  );
  return rowCount ? POINTS_PER_POST : 0;
}

/**
 * Sends a /promouvoir campaign for review and sets its points aside right away.
 * Returns null if the server doesn't have enough points.
 */
export async function createPromoRequest(p: Omit<PromoRequest, "id" | "status" | "campaign_id">) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // One /promouvoir at a time per server, so two quick requests can't spend the same points.
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [p.guild_id]);
    const { rows: bal } = await client.query<{ total: number }>(
      `SELECT COALESCE(SUM(delta), 0)::int AS total FROM point_events WHERE guild_id = $1`,
      [p.guild_id]
    );
    if (bal[0].total < p.points) {
      await client.query("ROLLBACK");
      return null;
    }
    const { rows } = await client.query<PromoRequest>(
      `INSERT INTO promo_requests (guild_id, user_id, title, description, url, image_url, theme, points)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [p.guild_id, p.user_id, p.title, p.description, p.url, p.image_url, p.theme, p.points]
    );
    await client.query(
      `INSERT INTO point_events (guild_id, delta, reason, ref_id) VALUES ($1, $2, 'promo', $3)`,
      [p.guild_id, -p.points, rows[0].id]
    );
    await client.query("COMMIT");
    return rows[0];
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

const WITH_GUILD = `SELECT r.*, g.name AS guild_name, g.lang FROM promo_requests r LEFT JOIN guilds g ON g.guild_id = r.guild_id`;

export async function unnotifiedPromos() {
  const { rows } = await pool.query<PromoRequest>(`${WITH_GUILD} WHERE r.status = 'pending' AND r.notified_at IS NULL ORDER BY r.id LIMIT 10`);
  return rows;
}

export async function markPromoNotified(id: number) {
  await pool.query(`UPDATE promo_requests SET notified_at = now() WHERE id = $1`, [id]);
}

export async function pendingPromos() {
  const { rows } = await pool.query<PromoRequest>(`${WITH_GUILD} WHERE r.status = 'pending' ORDER BY r.id LIMIT 25`);
  return rows;
}

/** Accepts a /promouvoir request: its campaign runs for as many posts as points spent, never on its own server. */
export async function approvePromo(id: number) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<PromoRequest>(
      `UPDATE promo_requests SET status = 'approved', decided_at = now() WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id]
    );
    const request = rows[0];
    if (!request) {
      await client.query("ROLLBACK");
      return null;
    }
    const { rows: guild } = await client.query<{ name: string | null; lang: string }>(
      `SELECT name, lang FROM guilds WHERE guild_id = $1`,
      [request.guild_id]
    );
    const { rows: created } = await client.query<Campaign>(
      `INSERT INTO campaigns (title, description, url, image_url, author, theme, max_posts, source_guild_id, video_id, min_watch_seconds, platform)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [request.title, request.description, request.url, request.image_url, guild[0]?.name ?? null, request.theme, request.points, request.guild_id,
       ...Object.values(videoFields(request.url))]
    );
    await client.query(`UPDATE promo_requests SET campaign_id = $2 WHERE id = $1`, [id, created[0].id]);
    await client.query("COMMIT");
    return { request: { ...request, guild_name: guild[0]?.name, lang: guild[0]?.lang }, campaign: created[0] };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Rejects a /promouvoir request and gives its points back. */
export async function rejectPromo(id: number) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<PromoRequest>(
      `UPDATE promo_requests SET status = 'rejected', decided_at = now() WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id]
    );
    const request = rows[0];
    if (!request) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query(
      `INSERT INTO point_events (guild_id, delta, reason, ref_id) VALUES ($1, $2, 'refund', $3)`,
      [request.guild_id, request.points, id]
    );
    const { rows: guild } = await client.query<{ lang: string }>(`SELECT lang FROM guilds WHERE guild_id = $1`, [request.guild_id]);
    await client.query("COMMIT");
    return { ...request, lang: guild[0]?.lang };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * /promouvoir requests decided in the website's admin space whose sender was not told yet.
 * Claimed first (sender_told_at), so a message is never sent twice.
 */
export async function claimWebDecisions() {
  const { rows } = await pool.query<PromoRequest & { report_token: string | null }>(
    `WITH claimed AS (
       UPDATE promo_requests SET sender_told_at = now()
       WHERE id IN (SELECT id FROM promo_requests WHERE decided_via = 'web' AND sender_told_at IS NULL AND status <> 'pending' ORDER BY id LIMIT 10)
       RETURNING *
     )
     SELECT c.*, g.name AS guild_name, g.lang, k.report_token
     FROM claimed c LEFT JOIN guilds g ON g.guild_id = c.guild_id LEFT JOIN campaigns k ON k.id = c.campaign_id`
  );
  return rows;
}

/**
 * Credits servers for the audience they really brought since the last run: each visitor's first click
 * on a server's link, and each qualified video view not flagged as suspicious. Every click and view is
 * processed once, even past the daily cap (the extra is not paid later). Returns the points given.
 */
export async function creditAudience() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Only one run at a time, even if two bot instances overlap during a deploy.
    const { rows: [lock] } = await client.query<{ ok: boolean }>("SELECT pg_try_advisory_xact_lock(724001) AS ok");
    if (!lock.ok) {
      await client.query("ROLLBACK");
      return 0;
    }
    const { rows: clicks } = await client.query<{ id: number; guild_id: string; first: boolean }>(
      `SELECT c.id, l.guild_id,
              NOT EXISTS (SELECT 1 FROM clicks e WHERE e.code = c.code AND e.visitor = c.visitor AND e.id < c.id) AS first
       FROM clicks c JOIN campaign_links l ON l.code = c.code
       WHERE c.rewarded_at IS NULL
       ORDER BY c.id LIMIT 5000`
    );
    const { rows: views } = await client.query<{ id: string; guild_id: string }>(
      `SELECT s.id, l.guild_id FROM watch_sessions s JOIN campaign_links l ON l.code = s.code
       WHERE s.rewarded_at IS NULL AND s.qualified_at IS NOT NULL AND s.flag IS NULL
       LIMIT 5000`
    );
    const perGuild = new Map<string, { visitors: number; views: number }>();
    const of = (g: string) => perGuild.get(g) ?? perGuild.set(g, { visitors: 0, views: 0 }).get(g)!;
    for (const c of clicks) if (c.first) of(c.guild_id).visitors++;
    for (const v of views) of(v.guild_id).views++;

    let given = 0;
    for (const [guildId, a] of perGuild) {
      const earned = a.visitors * POINTS_PER_VISITOR + a.views * POINTS_PER_VIEW;
      const { rows: [today] } = await client.query<{ total: number }>(
        `SELECT COALESCE(SUM(delta), 0)::int AS total FROM point_events
         WHERE guild_id = $1 AND reason = 'audience' AND created_at > now() - interval '24 hours'`,
        [guildId]
      );
      const delta = Math.min(earned, Math.max(0, DAILY_AUDIENCE_CAP - today.total));
      if (delta <= 0) continue;
      await client.query(
        `INSERT INTO point_events (guild_id, delta, reason, detail) VALUES ($1, $2::int, 'audience', $3)`,
        [guildId, delta, `${a.visitors}/${a.views}`]
      );
      given += delta;
    }
    if (clicks.length) await client.query(`UPDATE clicks SET rewarded_at = now() WHERE id = ANY($1::int[])`, [clicks.map((c) => c.id)]);
    if (views.length) await client.query(`UPDATE watch_sessions SET rewarded_at = now() WHERE id = ANY($1::text[])`, [views.map((v) => v.id)]);
    await client.query("COMMIT");
    return given;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Every 5 minutes: audience points. */
export function startAudienceCredit() {
  const tick = () => creditAudience().catch((err) => console.error("[points] audience credit failed", err));
  setInterval(tick, 5 * 60_000);
  void tick();
}
