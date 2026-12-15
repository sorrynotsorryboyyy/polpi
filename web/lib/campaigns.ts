import "server-only";
import { db } from "./db";

/** Free campaigns offered during launch. Each one is capped at 300 impressions by the bot. */
export const FREE_SLOTS = Number(process.env.FREE_CAMPAIGNS ?? 50);

/** Free spots still open: pending and approved requests use one, rejected ones free theirs. */
export async function freeSlotsLeft() {
  const pool = await db();
  const { rows } = await pool.query<{ used: number }>(
    `SELECT COUNT(*)::int AS used FROM campaign_requests WHERE status IN ('pending', 'approved')`
  );
  return Math.max(0, FREE_SLOTS - (rows[0]?.used ?? 0));
}
