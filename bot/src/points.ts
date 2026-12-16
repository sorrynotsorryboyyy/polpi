import { pool } from "./db.ts";
import type { Campaign } from "./store.ts";
import { videoFields } from "./video.ts";

/** Offered once, at a server's first /setup, so it can try /promouvoir right away. */
export const WELCOME_POINTS = 20;
/** Earned for each automatic post (not /publier, which is a test). */
export const POINTS_PER_POST = 1;
/** At most this many points from posts per server and per 24 hours, so a fast frequency can't farm points. */
export const DAILY_POINTS_CAP = 4;
/** Smallest /promouvoir campaign: 1 point = 1 post on another server. */
export const MIN_PROMO_POINTS = 10;

export type PointReason = "welcome" | "post" | "promo" | "refund";
export type PointEvent = { delta: number; reason: PointReason; created_at: Date };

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
            COALESCE(SUM(delta) FILTER (WHERE reason IN ('welcome', 'post')), 0)::int AS earned
     FROM point_events WHERE guild_id = $1`,
    [guildId]
  );
  const { rows: recent } = await pool.query<PointEvent>(
    `SELECT delta, reason, created_at FROM point_events WHERE guild_id = $1 ORDER BY id DESC LIMIT 6`,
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

/** Points for an automatic post, within the daily cap. Returns the points given. */
export async function earnForPost(guildId: string, postId: number) {
  const { rowCount } = await pool.query(
    `INSERT INTO point_events (guild_id, delta, reason, ref_id)
     SELECT $1, $2::int, 'post', $3::int
     WHERE (SELECT COALESCE(SUM(delta), 0)::int FROM point_events
            WHERE guild_id = $1 AND reason = 'post' AND created_at > now() - interval '24 hours') + $2::int <= $4::int`,
    [guildId, POINTS_PER_POST, postId, DAILY_POINTS_CAP]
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
