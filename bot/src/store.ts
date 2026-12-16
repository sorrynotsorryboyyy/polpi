import { randomBytes } from "node:crypto";
import { pool } from "./db.ts";
import { videoFields } from "./video.ts";

export type Guild = {
  guild_id: string;
  name: string | null;
  channel_id: string | null;
  frequency_hours: number;
  theme: string;
  lang: string;
  active: boolean;
  member_count: number | null;
  last_post_at: Date | null;
  review_channel_id: string | null;
};

export type Campaign = {
  id: number;
  title: string;
  description: string;
  url: string;
  image_url: string | null;
  author: string | null;
  button_label: string | null;
  theme: string | null;
  active: boolean;
  /** Stops showing after this many posts (free campaigns); null = no limit. */
  max_posts: number | null;
  /** YouTube video watched on the site; null for a plain link campaign. */
  video_id: string | null;
  /** Seconds of the video a visitor must watch for a qualified view. */
  min_watch_seconds: number | null;
  /** "youtube" or "twitch" for a video campaign (null: YouTube, or not a video). */
  platform: string | null;
  /** Secret of the advertiser's private results page. */
  report_token: string;
};

export type CampaignRequest = {
  id: number;
  email: string;
  name: string;
  kind: string;
  title: string;
  description: string;
  url: string;
  image_url: string | null;
  theme: string | null;
  lang: string;
  status: "pending" | "approved" | "rejected";
  campaign_id: number | null;
};

// ---- Servers ----

/** The bot joined a server (or is still in it at startup). */
export async function upsertGuild(guildId: string, name: string, memberCount: number | null) {
  await pool.query(
    `INSERT INTO guilds (guild_id, name, member_count) VALUES ($1, $2, $3)
     ON CONFLICT (guild_id) DO UPDATE SET name = EXCLUDED.name, member_count = EXCLUDED.member_count, left_at = NULL`,
    [guildId, name, memberCount]
  );
}

/** The bot was removed from a server: stop posting there. */
export async function markGuildLeft(guildId: string) {
  await pool.query(`UPDATE guilds SET left_at = now(), active = false WHERE guild_id = $1`, [guildId]);
}

export async function configureGuild(guildId: string, channelId: string, frequencyHours: number, theme: string) {
  await pool.query(
    `UPDATE guilds SET channel_id = $2, frequency_hours = $3, theme = $4, active = true WHERE guild_id = $1`,
    [guildId, channelId, frequencyHours, theme]
  );
}

export async function setGuildActive(guildId: string, active: boolean) {
  const { rowCount } = await pool.query(
    `UPDATE guilds SET active = $2 WHERE guild_id = $1 AND channel_id IS NOT NULL`,
    [guildId, active]
  );
  return (rowCount ?? 0) > 0;
}

export async function setGuildLang(guildId: string, lang: string) {
  await pool.query(`UPDATE guilds SET lang = $2 WHERE guild_id = $1`, [guildId, lang]);
}

export async function getGuild(guildId: string) {
  const { rows } = await pool.query<Guild>(`SELECT * FROM guilds WHERE guild_id = $1`, [guildId]);
  return rows[0] ?? null;
}

/** Active servers whose last post is older than their chosen frequency. */
export async function dueGuilds() {
  const { rows } = await pool.query<Guild>(
    `SELECT * FROM guilds
     WHERE active AND channel_id IS NOT NULL AND left_at IS NULL
       AND (last_post_at IS NULL OR last_post_at + frequency_hours * interval '1 hour' <= now())`
  );
  return rows;
}

export async function touchGuild(guildId: string) {
  await pool.query(`UPDATE guilds SET last_post_at = now() WHERE guild_id = $1`, [guildId]);
}

// ---- Campaigns ----

type NewCampaign = Omit<Campaign, "id" | "active" | "max_posts" | "video_id" | "min_watch_seconds" | "platform" | "report_token"> & {
  max_posts?: number | null;
  request_id?: number | null;
  min_watch_seconds?: number | null;
};

export async function createCampaign(c: NewCampaign) {
  const { rows } = await pool.query<Campaign>(
    `INSERT INTO campaigns (title, description, url, image_url, author, button_label, theme, max_posts, request_id, video_id, min_watch_seconds, platform)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
    [c.title, c.description, c.url, c.image_url, c.author, c.button_label, c.theme, c.max_posts ?? null, c.request_id ?? null,
     ...Object.values(videoFields(c.url, c.min_watch_seconds))]
  );
  return rows[0];
}

export async function listCampaigns() {
  const { rows } = await pool.query<Campaign & { posts: number; clicks: number }>(
    `SELECT c.*,
       (SELECT COUNT(*) FROM posts p WHERE p.campaign_id = c.id)::int AS posts,
       (SELECT COUNT(*) FROM clicks k JOIN campaign_links l ON l.code = k.code WHERE l.campaign_id = c.id)::int AS clicks
     FROM campaigns c ORDER BY c.id DESC LIMIT 25`
  );
  return rows;
}

export async function getCampaign(id: number) {
  const { rows } = await pool.query<Campaign>(`SELECT * FROM campaigns WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function setCampaignActive(id: number, active: boolean) {
  const { rowCount } = await pool.query(`UPDATE campaigns SET active = $2 WHERE id = $1`, [id, active]);
  return (rowCount ?? 0) > 0;
}

/**
 * The campaign to show next on a server: active, matching the server's theme (or open to all),
 * not past its post limit, and the one this server has shown the least, then the longest ago.
 */
export async function nextCampaignFor(guild: Pick<Guild, "guild_id" | "theme" | "review_channel_id">) {
  return (await nextCampaignsFor(guild, 1))[0] ?? null;
}

/** The next campaigns for a server, best first (the caller may skip some, e.g. a Twitch channel that is offline). */
export async function nextCampaignsFor(guild: Pick<Guild, "guild_id" | "theme" | "review_channel_id">, limit = 5) {
  // Never a campaign the server refused; with a review channel, only the ones it accepted.
  const { rows } = await pool.query<Campaign>(
    `SELECT c.* FROM campaigns c
     LEFT JOIN posts p ON p.campaign_id = c.id AND p.guild_id = $1
     LEFT JOIN guild_reviews r ON r.campaign_id = c.id AND r.guild_id = $1
     WHERE c.active AND (c.theme IS NULL OR c.theme = $2)
       AND (r.status IS NULL OR r.status <> 'rejected')
       AND ($4::boolean = false OR r.status = 'approved')
       AND (c.source_guild_id IS NULL OR c.source_guild_id <> $1)
       AND (c.max_posts IS NULL OR (SELECT COUNT(*) FROM posts a WHERE a.campaign_id = c.id) < c.max_posts)
     GROUP BY c.id
     ORDER BY COUNT(p.id), MAX(p.posted_at) NULLS FIRST, random()
     LIMIT $3`,
    [guild.guild_id, guild.theme, limit, guild.review_channel_id !== null]
  );
  return rows;
}

// ---- Free campaign requests (sent from the website) ----

/** Requests the owner has not been told about yet. */
export async function unnotifiedRequests() {
  const { rows } = await pool.query<CampaignRequest>(
    `SELECT * FROM campaign_requests WHERE status = 'pending' AND notified_at IS NULL ORDER BY id LIMIT 10`
  );
  return rows;
}

export async function markRequestNotified(id: number) {
  await pool.query(`UPDATE campaign_requests SET notified_at = now() WHERE id = $1`, [id]);
}

/** Requests still waiting for a decision, for /campagne demandes. */
export async function pendingRequests() {
  const { rows } = await pool.query<CampaignRequest>(
    `SELECT * FROM campaign_requests WHERE status = 'pending' ORDER BY id LIMIT 25`
  );
  return rows;
}

export async function getRequest(id: number) {
  const { rows } = await pool.query<CampaignRequest>(`SELECT * FROM campaign_requests WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

/**
 * Accepts a pending request: creates its campaign, capped at maxPosts.
 * Returns null if it was already decided (e.g. clicked twice).
 */
export async function approveRequest(id: number, maxPosts: number) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<CampaignRequest>(
      `UPDATE campaign_requests SET status = 'approved', decided_at = now()
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id]
    );
    const request = rows[0];
    if (!request) {
      await client.query("ROLLBACK");
      return null;
    }
    const { rows: created } = await client.query<Campaign>(
      `INSERT INTO campaigns (title, description, url, image_url, author, theme, max_posts, request_id, video_id, min_watch_seconds, platform)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [request.title, request.description, request.url, request.image_url, request.name, request.theme, maxPosts, request.id,
       ...Object.values(videoFields(request.url))]
    );
    await client.query(`UPDATE campaign_requests SET campaign_id = $2 WHERE id = $1`, [id, created[0].id]);
    await client.query("COMMIT");
    return { request, campaign: created[0] };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Rejects a pending request; its free spot opens again. Returns null if it was already decided. */
export async function rejectRequest(id: number) {
  const { rows } = await pool.query<CampaignRequest>(
    `UPDATE campaign_requests SET status = 'rejected', decided_at = now()
     WHERE id = $1 AND status = 'pending' RETURNING *`,
    [id]
  );
  return rows[0] ?? null;
}

// ---- Tracking ----

const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newCode() {
  return [...randomBytes(8)].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** One tracking code per campaign and server, so clicks can be attributed to the server. */
export async function trackingCode(campaignId: number, guildId: string) {
  await pool.query(
    `INSERT INTO campaign_links (code, campaign_id, guild_id) VALUES ($1, $2, $3)
     ON CONFLICT (campaign_id, guild_id) DO NOTHING`,
    [newCode(), campaignId, guildId]
  );
  const { rows } = await pool.query<{ code: string }>(
    `SELECT code FROM campaign_links WHERE campaign_id = $1 AND guild_id = $2`,
    [campaignId, guildId]
  );
  return rows[0].code;
}

export async function recordPost(campaignId: number, guildId: string, channelId: string, messageId: string, memberCount: number | null) {
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO posts (campaign_id, guild_id, channel_id, message_id, member_count) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [campaignId, guildId, channelId, messageId, memberCount]
  );
  return rows[0].id;
}

// ---- Stats ----

export type CampaignStats = {
  title: string;
  posts: number;
  clicks: number;
  visitors: number;
  servers: number;
  /** Video campaigns only (null otherwise): qualified views, average seconds watched, views set aside as suspicious. */
  min_watch_seconds: number | null;
  qualified: number;
  avg_watch: number;
  flagged: number;
};

/** Per-campaign results, for one server or (guildId = null) across the network. */
export async function campaignStats(opts: { guildId?: string | null; campaignId?: number | null }) {
  const { rows } = await pool.query<CampaignStats>(
    `SELECT c.title,
       (SELECT COUNT(*) FROM posts p WHERE p.campaign_id = c.id AND ($1::text IS NULL OR p.guild_id = $1))::int AS posts,
       (SELECT COUNT(DISTINCT p.guild_id) FROM posts p WHERE p.campaign_id = c.id AND ($1::text IS NULL OR p.guild_id = $1))::int AS servers,
       (SELECT COUNT(*) FROM clicks k JOIN campaign_links l ON l.code = k.code
          WHERE l.campaign_id = c.id AND ($1::text IS NULL OR l.guild_id = $1))::int AS clicks,
       (SELECT COUNT(DISTINCT k.visitor) FROM clicks k JOIN campaign_links l ON l.code = k.code
          WHERE l.campaign_id = c.id AND ($1::text IS NULL OR l.guild_id = $1))::int AS visitors,
       c.min_watch_seconds,
       (SELECT COUNT(*) FROM watch_sessions w JOIN campaign_links l ON l.code = w.code
          WHERE w.campaign_id = c.id AND w.qualified_at IS NOT NULL AND w.flag IS NULL
            AND ($1::text IS NULL OR l.guild_id = $1))::int AS qualified,
       (SELECT COALESCE(ROUND(AVG(w.watched)), 0) FROM watch_sessions w JOIN campaign_links l ON l.code = w.code
          WHERE w.campaign_id = c.id AND w.watched > 0 AND ($1::text IS NULL OR l.guild_id = $1))::int AS avg_watch,
       (SELECT COUNT(*) FROM watch_sessions w JOIN campaign_links l ON l.code = w.code
          WHERE w.campaign_id = c.id AND w.flag IS NOT NULL AND ($1::text IS NULL OR l.guild_id = $1))::int AS flagged
     FROM campaigns c
     WHERE ($2::int IS NULL OR c.id = $2)
       AND ($1::text IS NULL OR EXISTS (SELECT 1 FROM posts p WHERE p.campaign_id = c.id AND p.guild_id = $1))
     ORDER BY c.id DESC LIMIT 15`,
    [opts.guildId ?? null, opts.campaignId ?? null]
  );
  return rows;
}
