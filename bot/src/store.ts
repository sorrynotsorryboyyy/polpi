import { randomBytes } from "node:crypto";
import { pool } from "./db.ts";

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

export async function createCampaign(c: Omit<Campaign, "id" | "active">) {
  const { rows } = await pool.query<Campaign>(
    `INSERT INTO campaigns (title, description, url, image_url, author, button_label, theme)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [c.title, c.description, c.url, c.image_url, c.author, c.button_label, c.theme]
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
 * and the one this server has shown the least, then the longest ago.
 */
export async function nextCampaignFor(guild: Pick<Guild, "guild_id" | "theme">) {
  const { rows } = await pool.query<Campaign>(
    `SELECT c.* FROM campaigns c
     LEFT JOIN posts p ON p.campaign_id = c.id AND p.guild_id = $1
     WHERE c.active AND (c.theme IS NULL OR c.theme = $2)
     GROUP BY c.id
     ORDER BY COUNT(p.id), MAX(p.posted_at) NULLS FIRST, random()
     LIMIT 1`,
    [guild.guild_id, guild.theme]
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
  await pool.query(
    `INSERT INTO posts (campaign_id, guild_id, channel_id, message_id, member_count) VALUES ($1, $2, $3, $4, $5)`,
    [campaignId, guildId, channelId, messageId, memberCount]
  );
}

// ---- Stats ----

export type CampaignStats = { title: string; posts: number; clicks: number; visitors: number; servers: number };

/** Per-campaign results, for one server or (guildId = null) across the network. */
export async function campaignStats(opts: { guildId?: string | null; campaignId?: number | null }) {
  const { rows } = await pool.query<CampaignStats>(
    `SELECT c.title,
       (SELECT COUNT(*) FROM posts p WHERE p.campaign_id = c.id AND ($1::text IS NULL OR p.guild_id = $1))::int AS posts,
       (SELECT COUNT(DISTINCT p.guild_id) FROM posts p WHERE p.campaign_id = c.id AND ($1::text IS NULL OR p.guild_id = $1))::int AS servers,
       (SELECT COUNT(*) FROM clicks k JOIN campaign_links l ON l.code = k.code
          WHERE l.campaign_id = c.id AND ($1::text IS NULL OR l.guild_id = $1))::int AS clicks,
       (SELECT COUNT(DISTINCT k.visitor) FROM clicks k JOIN campaign_links l ON l.code = k.code
          WHERE l.campaign_id = c.id AND ($1::text IS NULL OR l.guild_id = $1))::int AS visitors
     FROM campaigns c
     WHERE ($2::int IS NULL OR c.id = $2)
       AND ($1::text IS NULL OR EXISTS (SELECT 1 FROM posts p WHERE p.campaign_id = c.id AND p.guild_id = $1))
     ORDER BY c.id DESC LIMIT 15`,
    [opts.guildId ?? null, opts.campaignId ?? null]
  );
  return rows;
}
