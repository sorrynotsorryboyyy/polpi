import { db } from "@/lib/db";
import { authorized, csvResponse } from "@/lib/admin";

const COLUMNS = ["created_at", "updated_at", "email", "name", "kind", "budget", "link", "message", "lang"];

/** GET /api/advertisers/export?token=ADMIN_TOKEN → CSV of all advertiser leads. */
export async function GET(request: Request) {
  if (!(await authorized(request))) return new Response("Unauthorized", { status: 401 });
  const pool = await db();
  const { rows } = await pool.query(`SELECT ${COLUMNS.join(", ")} FROM advertisers ORDER BY created_at`);
  return csvResponse("polpi-advertisers.csv", COLUMNS, rows);
}
