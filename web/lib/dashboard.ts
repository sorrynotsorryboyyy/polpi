import "server-only";
import { db } from "./db";
import { fr } from "@/dictionaries/fr";

/** Same choices as the bot's /setup (bot/src/themes.ts). */
export const FREQUENCIES = [1, 3, 6, 12, 24, 48, 168] as const;
const THEMES = fr.waitlist.themeOptions.map((o) => o.value);

export type GuildSettings = {
  guild_id: string;
  name: string | null;
  channel_id: string | null;
  frequency_hours: number;
  theme: string;
  lang: string;
  active: boolean;
  member_count: number | null;
  review_channel_id: string | null;
  last_post_at: Date | null;
  left_at: Date | null;
};

export type PointRow = { delta: number; reason: string; detail: string | null; created_at: Date };
export type Totals = { posts: number; clicks: number; visitors: number; qualified: number };
export type ReviewStatus = "pending" | "approved" | "rejected";
export type GuildCampaign = {
  id: number;
  title: string;
  author: string | null;
  url: string;
  theme: string | null;
  platform: string | null;
  video_id: string | null;
  /** Can still be shown here (active, right niche, not finished). */
  available: boolean;
  status: ReviewStatus | null;
  posts: number;
  visitors: number;
  qualified: number;
};

export type GuildDashboard = {
  settings: GuildSettings;
  balance: number;
  earned: number;
  history: PointRow[];
  total: Totals;
  week: Totals;
  campaigns: GuildCampaign[];
};

/** Which of these servers have Polpi (bot present), with their settings. */
export async function installedGuilds(ids: string[]) {
  if (ids.length === 0) return new Map<string, GuildSettings>();
  const pool = await db();
  try {
    const { rows } = await pool.query<GuildSettings>(`SELECT * FROM guilds WHERE guild_id = ANY($1::text[]) AND left_at IS NULL`, [ids]);
    return new Map(rows.map((r) => [r.guild_id, r]));
  } catch {
    return new Map<string, GuildSettings>(); // The bot's tables don't exist yet.
  }
}

const totalsSql = (since: string) => `
  SELECT
    (SELECT COUNT(*) FROM posts p WHERE p.guild_id = $1 ${since.replace("{t}", "p.posted_at")})::int AS posts,
    (SELECT COUNT(*) FROM clicks k JOIN campaign_links l ON l.code = k.code WHERE l.guild_id = $1 ${since.replace("{t}", "k.clicked_at")})::int AS clicks,
    (SELECT COUNT(DISTINCT (k.code, k.visitor)) FROM clicks k JOIN campaign_links l ON l.code = k.code WHERE l.guild_id = $1 ${since.replace("{t}", "k.clicked_at")})::int AS visitors,
    (SELECT COUNT(*) FROM watch_sessions w JOIN campaign_links l ON l.code = w.code
      WHERE l.guild_id = $1 AND w.qualified_at IS NOT NULL AND w.flag IS NULL ${since.replace("{t}", "w.qualified_at")})::int AS qualified`;

/** Everything the dashboard shows for one server, or null if Polpi is not on it. */
export async function guildDashboard(guildId: string): Promise<GuildDashboard | null> {
  const pool = await db();
  const { rows: [settings] } = await pool.query<GuildSettings>(`SELECT * FROM guilds WHERE guild_id = $1 AND left_at IS NULL`, [guildId]);
  if (!settings) return null;

  const [points, history, total, week, campaigns] = await Promise.all([
    pool.query<{ balance: number; earned: number }>(
      `SELECT COALESCE(SUM(delta), 0)::int AS balance,
              COALESCE(SUM(delta) FILTER (WHERE reason IN ('welcome', 'post', 'audience')), 0)::int AS earned
       FROM point_events WHERE guild_id = $1`,
      [guildId]
    ),
    pool.query<PointRow>(
      `SELECT delta, reason, detail, created_at FROM point_events WHERE guild_id = $1 ORDER BY id DESC LIMIT 12`,
      [guildId]
    ),
    pool.query<Totals>(totalsSql(""), [guildId]),
    pool.query<Totals>(totalsSql("AND {t} > now() - interval '7 days'"), [guildId]),
    // Campaigns that can still be shown here, plus the ones already shown here.
    pool.query<GuildCampaign>(
      `SELECT c.id, c.title, c.author, c.url, c.theme, c.platform, c.video_id, r.status,
         (c.active AND (c.theme IS NULL OR c.theme = $2)
           AND (c.source_guild_id IS NULL OR c.source_guild_id <> $1)
           AND (c.max_posts IS NULL OR (SELECT COUNT(*) FROM posts a WHERE a.campaign_id = c.id) < c.max_posts)) AS available,
         (SELECT COUNT(*) FROM posts p WHERE p.campaign_id = c.id AND p.guild_id = $1)::int AS posts,
         (SELECT COUNT(DISTINCT k.visitor) FROM clicks k WHERE k.code = l.code)::int AS visitors,
         (SELECT COUNT(*) FROM watch_sessions w WHERE w.code = l.code AND w.qualified_at IS NOT NULL AND w.flag IS NULL)::int AS qualified
       FROM campaigns c
       LEFT JOIN campaign_links l ON l.campaign_id = c.id AND l.guild_id = $1
       LEFT JOIN guild_reviews r ON r.campaign_id = c.id AND r.guild_id = $1
       WHERE (c.active AND (c.theme IS NULL OR c.theme = $2) AND (c.source_guild_id IS NULL OR c.source_guild_id <> $1))
          OR EXISTS (SELECT 1 FROM posts p WHERE p.campaign_id = c.id AND p.guild_id = $1)
       ORDER BY c.id DESC
       LIMIT 50`,
      [guildId, settings.theme]
    ),
  ]);
  return {
    settings,
    balance: points.rows[0].balance,
    earned: points.rows[0].earned,
    history: history.rows,
    total: total.rows[0],
    week: week.rows[0],
    campaigns: campaigns.rows,
  };
}

// ---- Changes (each one checked by the API route: signed in and allowed to manage the server) ----

export type SettingsInput = { frequency: number; theme: string; lang: string; active: boolean };

export function validSettings(v: Partial<Record<keyof SettingsInput, unknown>>): SettingsInput | null {
  const frequency = Number(v.frequency);
  if (!FREQUENCIES.includes(frequency as (typeof FREQUENCIES)[number])) return null;
  if (typeof v.theme !== "string" || !THEMES.includes(v.theme)) return null;
  if (v.lang !== "fr" && v.lang !== "en") return null;
  if (typeof v.active !== "boolean") return null;
  return { frequency, theme: v.theme, lang: v.lang, active: v.active };
}

/** Saves the settings. Campaigns only run once a channel was chosen with /setup in Discord. */
export async function saveSettings(guildId: string, s: SettingsInput) {
  const pool = await db();
  const { rowCount } = await pool.query(
    `UPDATE guilds SET frequency_hours = $2, theme = $3, lang = $4, active = $5 AND channel_id IS NOT NULL
     WHERE guild_id = $1 AND left_at IS NULL`,
    [guildId, s.frequency, s.theme, s.lang, s.active]
  );
  return (rowCount ?? 0) > 0;
}

/** Back to automatic mode: every campaign of the niche is shown, except refused ones. */
export async function automaticMode(guildId: string) {
  const pool = await db();
  await pool.query(`UPDATE guilds SET review_channel_id = NULL WHERE guild_id = $1`, [guildId]);
}

export async function decide(guildId: string, campaignId: number, status: "approved" | "rejected", userId: string) {
  const pool = await db();
  const { rowCount } = await pool.query(
    `INSERT INTO guild_reviews (guild_id, campaign_id, status, decided_by, decided_at)
     SELECT $1, id, $3, $4, now() FROM campaigns WHERE id = $2
     ON CONFLICT (guild_id, campaign_id) DO UPDATE
       SET status = EXCLUDED.status, decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at`,
    [guildId, campaignId, status, userId]
  );
  return (rowCount ?? 0) > 0;
}

/** Changes come only from Polpi's own pages (blocks cross-site form posts). */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}
