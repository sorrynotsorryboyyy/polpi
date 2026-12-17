import { db } from "@/lib/db";
import { authorized, csvResponse } from "@/lib/admin";

const COLUMNS = [
  "created_at", "email", "discord_user", "server_name", "server_invite", "guild_id", "member_count",
  "member_count_at", "member_range", "theme", "lang",
];

/** GET /api/waitlist/export?token=ADMIN_TOKEN → CSV of all partner-server sign-ups. */
export async function GET(request: Request) {
  if (!(await authorized(request))) return new Response("Unauthorized", { status: 401 });
  const pool = await db();
  const { rows } = await pool.query(`SELECT ${COLUMNS.join(", ")} FROM waitlist ORDER BY created_at`);
  return csvResponse("polpi-partners.csv", COLUMNS, rows);
}
