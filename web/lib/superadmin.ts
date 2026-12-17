import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { FREE_SLOTS } from "./campaigns";
import { videoFields, WATCH_CHOICES } from "./video";
import { fr } from "@/dictionaries/fr";

/**
 * The Polpi team's admin space (/<lang>/admin): the whole network at a glance, the requests to decide,
 * every campaign and every server. Each change is checked by /api/admin (signed in as OWNER_ID).
 * Same rules as the bot's buttons (bot/src/store.ts, bot/src/points.ts).
 */

export const FREE_MAX_POSTS = Number(process.env.FREE_MAX_POSTS ?? 300);
const THEMES = fr.waitlist.themeOptions.map((o) => o.value);

export type Overview = {
  servers: number;
  activeServers: number;
  reach: number;
  left: number;
  campaigns: number;
  activeCampaigns: number;
  freeLeft: number;
  pending: number;
  posts7: number;
  visitors7: number;
  qualified7: number;
  flagged7: number;
  waitlist: number;
  advertisers: number;
  points: number;
};

export type FreeRequest = {
  id: number; email: string; name: string; kind: string; title: string; description: string; url: string;
  image_url: string | null; theme: string | null; lang: string; created_at: Date;
};
export type PromoRequest = {
  id: number; guild_id: string; guild_name: string | null; user_id: string; title: string; description: string; url: string;
  image_url: string | null; theme: string | null; points: number; created_at: Date;
};
export type AdminCampaign = {
  id: number; title: string; description: string; url: string; image_url: string | null; author: string | null;
  button_label: string | null; theme: string | null; active: boolean; max_posts: number | null; platform: string | null;
  video_id: string | null; min_watch_seconds: number | null; report_token: string; created_at: Date;
  source: "free" | "promo" | "team"; source_name: string | null; email: string | null;
  posts: number; servers: number; visitors: number; qualified: number; flagged: number;
};
export type AdminGuild = {
  guild_id: string; name: string | null; member_count: number | null; theme: string; lang: string; active: boolean;
  channel_id: string | null; review: boolean; last_post_at: Date | null; joined_at: Date;
  balance: number; posts: number; visitors: number; qualified: number; flagged: number;
};

const int = (n: unknown) => Number(n ?? 0);

/** Queries on the bot's tables fail before the bot has created them: then the page shows zeros. */
async function safe<T>(fallback: T, run: () => Promise<T>) {
  try {
    return await run();
  } catch (err) {
    if ((err as { code?: string }).code === "42P01") return fallback; // undefined_table
    throw err;
  }
}

export async function overview(): Promise<Overview> {
  const pool = await db();
  return safe<Overview>(
    { servers: 0, activeServers: 0, reach: 0, left: 0, campaigns: 0, activeCampaigns: 0, freeLeft: FREE_SLOTS, pending: 0, posts7: 0, visitors7: 0, qualified7: 0, flagged7: 0, waitlist: 0, advertisers: 0, points: 0 },
    async () => {
      const { rows: [r] } = await pool.query(`SELECT
        (SELECT COUNT(*) FROM guilds WHERE left_at IS NULL)::int AS servers,
        (SELECT COUNT(*) FROM guilds WHERE left_at IS NULL AND active AND channel_id IS NOT NULL)::int AS active_servers,
        (SELECT COALESCE(SUM(member_count), 0) FROM guilds WHERE left_at IS NULL AND active AND channel_id IS NOT NULL)::int AS reach,
        (SELECT COUNT(*) FROM guilds WHERE left_at IS NOT NULL)::int AS left_count,
        (SELECT COUNT(*) FROM campaigns)::int AS campaigns,
        (SELECT COUNT(*) FROM campaigns c WHERE c.active AND (c.max_posts IS NULL OR (SELECT COUNT(*) FROM posts p WHERE p.campaign_id = c.id) < c.max_posts))::int AS active_campaigns,
        (SELECT COUNT(*) FROM campaign_requests WHERE status IN ('pending', 'approved'))::int AS free_used,
        ((SELECT COUNT(*) FROM campaign_requests WHERE status = 'pending') + (SELECT COUNT(*) FROM promo_requests WHERE status = 'pending'))::int AS pending,
        (SELECT COUNT(*) FROM posts WHERE posted_at > now() - interval '7 days')::int AS posts7,
        (SELECT COUNT(DISTINCT (code, visitor)) FROM clicks WHERE clicked_at > now() - interval '7 days')::int AS visitors7,
        (SELECT COUNT(*) FROM watch_sessions WHERE qualified_at > now() - interval '7 days' AND flag IS NULL)::int AS qualified7,
        (SELECT COUNT(*) FROM watch_sessions WHERE started_at > now() - interval '7 days' AND flag IS NOT NULL)::int AS flagged7,
        (SELECT COUNT(*) FROM waitlist)::int AS waitlist,
        (SELECT COUNT(*) FROM advertisers)::int AS advertisers,
        (SELECT COALESCE(SUM(delta), 0) FROM point_events)::int AS points`);
      return {
        servers: int(r.servers), activeServers: int(r.active_servers), reach: int(r.reach), left: int(r.left_count),
        campaigns: int(r.campaigns), activeCampaigns: int(r.active_campaigns), freeLeft: Math.max(0, FREE_SLOTS - int(r.free_used)),
        pending: int(r.pending), posts7: int(r.posts7), visitors7: int(r.visitors7), qualified7: int(r.qualified7),
        flagged7: int(r.flagged7), waitlist: int(r.waitlist), advertisers: int(r.advertisers), points: int(r.points),
      };
    }
  );
}

export async function pendingRequests() {
  const pool = await db();
  const [free, promo] = await Promise.all([
    safe([] as FreeRequest[], async () =>
      (await pool.query<FreeRequest>(`SELECT * FROM campaign_requests WHERE status = 'pending' ORDER BY id`)).rows),
    safe([] as PromoRequest[], async () =>
      (await pool.query<PromoRequest>(
        `SELECT r.*, g.name AS guild_name FROM promo_requests r LEFT JOIN guilds g ON g.guild_id = r.guild_id
         WHERE r.status = 'pending' ORDER BY r.id`
      )).rows),
  ]);
  return { free, promo };
}

export async function allCampaigns() {
  const pool = await db();
  return safe([] as AdminCampaign[], async () =>
    (await pool.query<AdminCampaign>(
      `SELECT c.id, c.title, c.description, c.url, c.image_url, c.author, c.button_label, c.theme, c.active, c.max_posts,
         c.platform, c.video_id, c.min_watch_seconds, c.report_token, c.created_at,
         CASE WHEN c.request_id IS NOT NULL THEN 'free' WHEN c.source_guild_id IS NOT NULL THEN 'promo' ELSE 'team' END AS source,
         COALESCE(q.name, g.name) AS source_name, q.email,
         (SELECT COUNT(*) FROM posts p WHERE p.campaign_id = c.id)::int AS posts,
         (SELECT COUNT(DISTINCT p.guild_id) FROM posts p WHERE p.campaign_id = c.id)::int AS servers,
         (SELECT COUNT(DISTINCT (k.code, k.visitor)) FROM clicks k JOIN campaign_links l ON l.code = k.code WHERE l.campaign_id = c.id)::int AS visitors,
         (SELECT COUNT(*) FROM watch_sessions w WHERE w.campaign_id = c.id AND w.qualified_at IS NOT NULL AND w.flag IS NULL)::int AS qualified,
         (SELECT COUNT(*) FROM watch_sessions w WHERE w.campaign_id = c.id AND w.flag IS NOT NULL)::int AS flagged
       FROM campaigns c
       LEFT JOIN campaign_requests q ON q.id = c.request_id
       LEFT JOIN guilds g ON g.guild_id = c.source_guild_id
       ORDER BY c.id DESC LIMIT 200`
    )).rows);
}

export async function allGuilds() {
  const pool = await db();
  return safe([] as AdminGuild[], async () =>
    (await pool.query<AdminGuild>(
      `SELECT g.guild_id, g.name, g.member_count, g.theme, g.lang, g.active, g.channel_id,
         g.review_channel_id IS NOT NULL AS review, g.last_post_at, g.joined_at,
         (SELECT COALESCE(SUM(delta), 0) FROM point_events e WHERE e.guild_id = g.guild_id)::int AS balance,
         (SELECT COUNT(*) FROM posts p WHERE p.guild_id = g.guild_id)::int AS posts,
         (SELECT COUNT(DISTINCT (k.code, k.visitor)) FROM clicks k JOIN campaign_links l ON l.code = k.code WHERE l.guild_id = g.guild_id)::int AS visitors,
         (SELECT COUNT(*) FROM watch_sessions w JOIN campaign_links l ON l.code = w.code WHERE l.guild_id = g.guild_id AND w.qualified_at IS NOT NULL AND w.flag IS NULL)::int AS qualified,
         (SELECT COUNT(*) FROM watch_sessions w JOIN campaign_links l ON l.code = w.code WHERE l.guild_id = g.guild_id AND w.flag IS NOT NULL)::int AS flagged
       FROM guilds g WHERE g.left_at IS NULL
       ORDER BY g.member_count DESC NULLS LAST, g.name LIMIT 500`
    )).rows);
}

// ---- Changes ----

async function transaction<T>(run: (client: PoolClient) => Promise<T>) {
  const client = await (await db()).connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

const INSERT_CAMPAIGN = `INSERT INTO campaigns (title, description, url, image_url, author, theme, max_posts, request_id, source_guild_id, video_id, min_watch_seconds, platform)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id, report_token`;

/** Accepts a free campaign request (same as the ✅ button in Discord). Null if already decided. */
export async function approveFree(id: number) {
  return transaction(async (client) => {
    const { rows: [r] } = await client.query<FreeRequest>(
      `UPDATE campaign_requests SET status = 'approved', decided_at = now() WHERE id = $1 AND status = 'pending' RETURNING *`, [id]);
    if (!r) return null;
    const { rows: [c] } = await client.query<{ id: number; report_token: string }>(INSERT_CAMPAIGN,
      [r.title, r.description, r.url, r.image_url, r.name, r.theme, FREE_MAX_POSTS, r.id, null, ...videoFields(r.url)]);
    await client.query(`UPDATE campaign_requests SET campaign_id = $2 WHERE id = $1`, [id, c.id]);
    return { campaignId: c.id, reportToken: c.report_token, email: r.email, lang: r.lang };
  });
}

export async function rejectFree(id: number) {
  const pool = await db();
  const { rows } = await pool.query<{ email: string }>(
    `UPDATE campaign_requests SET status = 'rejected', decided_at = now() WHERE id = $1 AND status = 'pending' RETURNING email`, [id]);
  return rows[0] ?? null;
}

/** Accepts a /promouvoir request; the bot tells the admin who sent it (decided_via = 'web'). */
export async function approvePromo(id: number) {
  return transaction(async (client) => {
    const { rows: [r] } = await client.query<PromoRequest>(
      `UPDATE promo_requests SET status = 'approved', decided_at = now(), decided_via = 'web' WHERE id = $1 AND status = 'pending' RETURNING *`, [id]);
    if (!r) return null;
    const { rows: g } = await client.query<{ name: string | null }>(`SELECT name FROM guilds WHERE guild_id = $1`, [r.guild_id]);
    const { rows: [c] } = await client.query<{ id: number; report_token: string }>(INSERT_CAMPAIGN,
      [r.title, r.description, r.url, r.image_url, g[0]?.name ?? null, r.theme, r.points, null, r.guild_id, ...videoFields(r.url)]);
    await client.query(`UPDATE promo_requests SET campaign_id = $2 WHERE id = $1`, [id, c.id]);
    return { campaignId: c.id };
  });
}

/** Rejects a /promouvoir request and gives its points back. */
export async function rejectPromo(id: number) {
  return transaction(async (client) => {
    const { rows: [r] } = await client.query<PromoRequest>(
      `UPDATE promo_requests SET status = 'rejected', decided_at = now(), decided_via = 'web' WHERE id = $1 AND status = 'pending' RETURNING *`, [id]);
    if (!r) return null;
    await client.query(`INSERT INTO point_events (guild_id, delta, reason, ref_id) VALUES ($1, $2, 'refund', $3)`, [r.guild_id, r.points, id]);
    return { points: r.points };
  });
}

export type CampaignInput = {
  title: string; description: string; url: string; image_url: string | null; author: string | null;
  button_label: string | null; theme: string | null; max_posts: number | null; min_watch_seconds: number | null;
};

const text = (v: unknown, max: number, required: boolean) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return required ? undefined : null;
  return s.length <= max ? s : undefined;
};
const link = (v: unknown, required: boolean) => {
  const s = text(v, 500, required);
  if (s === undefined || s === null) return s;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? s : undefined;
  } catch {
    return undefined;
  }
};

/** Checks the campaign form. Null when something is missing or wrong. */
export function validCampaign(v: Record<string, unknown>): CampaignInput | null {
  const title = text(v.title, 200, true);
  const description = text(v.description, 1000, true);
  const url = link(v.url, true);
  const image_url = link(v.image_url, false);
  const author = text(v.author, 100, false);
  const button_label = text(v.button_label, 40, false);
  const theme = v.theme === "" || v.theme == null ? null : typeof v.theme === "string" && THEMES.includes(v.theme) ? v.theme : undefined;
  const max = v.max_posts === "" || v.max_posts == null ? null : Number(v.max_posts);
  const max_posts = max === null ? null : Number.isInteger(max) && max > 0 && max <= 100000 ? max : undefined;
  const watch = v.min_watch_seconds === "" || v.min_watch_seconds == null ? null : Number(v.min_watch_seconds);
  const min_watch_seconds = watch === null ? null : WATCH_CHOICES.includes(watch) ? watch : undefined;
  if (!title || !description || !url || [image_url, author, button_label, theme, max_posts, min_watch_seconds].includes(undefined)) return null;
  return {
    title, description, url, image_url: image_url ?? null, author: author ?? null, button_label: button_label ?? null,
    theme: theme ?? null, max_posts: max_posts ?? null, min_watch_seconds: min_watch_seconds ?? null,
  };
}

export async function createCampaign(c: CampaignInput) {
  const pool = await db();
  const { rows: [created] } = await pool.query<{ id: number }>(
    `INSERT INTO campaigns (title, description, url, image_url, author, button_label, theme, max_posts, video_id, min_watch_seconds, platform)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [c.title, c.description, c.url, c.image_url, c.author, c.button_label, c.theme, c.max_posts, ...videoFields(c.url, c.min_watch_seconds)]
  );
  return created.id;
}

/** Changes a campaign. Ads already posted in Discord keep their old text; the next ones use the new one. */
export async function updateCampaign(id: number, c: CampaignInput) {
  const pool = await db();
  const { rowCount } = await pool.query(
    `UPDATE campaigns SET title = $2, description = $3, url = $4, image_url = $5, author = $6, button_label = $7, theme = $8,
       max_posts = $9, video_id = $10, min_watch_seconds = $11, platform = $12
     WHERE id = $1`,
    [id, c.title, c.description, c.url, c.image_url, c.author, c.button_label, c.theme, c.max_posts, ...videoFields(c.url, c.min_watch_seconds)]
  );
  return (rowCount ?? 0) > 0;
}

export async function setCampaignActive(id: number, active: boolean) {
  const pool = await db();
  const { rowCount } = await pool.query(`UPDATE campaigns SET active = $2 WHERE id = $1`, [id, active]);
  return (rowCount ?? 0) > 0;
}

/** Pauses or resumes the ads of a server (resuming needs a channel chosen with /setup). */
export async function setGuildActive(guildId: string, active: boolean) {
  const pool = await db();
  const { rowCount } = await pool.query(
    `UPDATE guilds SET active = $2 AND channel_id IS NOT NULL WHERE guild_id = $1 AND left_at IS NULL`, [guildId, active]);
  return (rowCount ?? 0) > 0;
}

/** Gives or takes points (never below zero). The note shows in the server's history. */
export async function adjustPoints(guildId: string, delta: number, note: string | null) {
  return transaction(async (client) => {
    const { rows: [g] } = await client.query<{ balance: number }>(
      `SELECT (SELECT COALESCE(SUM(delta), 0) FROM point_events WHERE guild_id = $1)::int AS balance
       FROM guilds WHERE guild_id = $1 AND left_at IS NULL FOR UPDATE`, [guildId]);
    if (!g || g.balance + delta < 0) return false;
    await client.query(`INSERT INTO point_events (guild_id, delta, reason, detail) VALUES ($1, $2, 'admin', $3)`, [guildId, delta, note]);
    return true;
  });
}
