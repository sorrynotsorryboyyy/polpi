import "server-only";
import { db } from "./db";

export type Report = {
  title: string;
  author: string | null;
  url: string;
  active: boolean;
  created_at: Date;
  max_posts: number | null;
  platform: string | null;
  video_id: string | null;
  min_watch_seconds: number | null;
  /** Times the ad was posted, on how many servers, and the members of those servers added up (potential reach). */
  posts: number;
  servers: number;
  reach: number;
  last_post_at: Date | null;
  clicks: number;
  visitors: number;
  /** Video campaigns: views past the minimum watch time (suspicious ones left out) and average seconds watched. */
  qualified: number;
  avg_watch: number;
};

/**
 * A campaign's results, from the secret token of its private page. Partner servers are counted,
 * never named. Returns null for an unknown token.
 */
export async function getReport(token: string): Promise<Report | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const pool = await db();
  try {
    const { rows } = await pool.query<Report>(
      `SELECT c.title, c.author, c.url, c.active, c.created_at, c.max_posts, c.platform, c.video_id, c.min_watch_seconds,
         (SELECT COUNT(*) FROM posts p WHERE p.campaign_id = c.id)::int AS posts,
         (SELECT COUNT(DISTINCT p.guild_id) FROM posts p WHERE p.campaign_id = c.id)::int AS servers,
         (SELECT COALESCE(SUM(p.member_count), 0) FROM posts p WHERE p.campaign_id = c.id)::int AS reach,
         (SELECT MAX(p.posted_at) FROM posts p WHERE p.campaign_id = c.id) AS last_post_at,
         (SELECT COUNT(*) FROM clicks k JOIN campaign_links l ON l.code = k.code WHERE l.campaign_id = c.id)::int AS clicks,
         (SELECT COUNT(DISTINCT k.visitor) FROM clicks k JOIN campaign_links l ON l.code = k.code WHERE l.campaign_id = c.id)::int AS visitors,
         (SELECT COUNT(*) FROM watch_sessions w
            WHERE w.campaign_id = c.id AND w.qualified_at IS NOT NULL AND w.flag IS NULL)::int AS qualified,
         (SELECT COALESCE(ROUND(AVG(w.watched)), 0) FROM watch_sessions w
            WHERE w.campaign_id = c.id AND w.watched > 0)::int AS avg_watch
       FROM campaigns c WHERE c.report_token = $1`,
      [token]
    );
    return rows[0] ?? null;
  } catch {
    return null; // The bot's tables don't exist yet.
  }
}
