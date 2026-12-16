import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { visitorOf } from "@/lib/visitor";

const CODE_RE = /^[A-Za-z0-9]{6,16}$/;

/**
 * GET /c/<code>: tracking link of an ad shown by the bot (one code per campaign and server).
 * Records the click, then redirects to the advertiser's link.
 */
export async function GET(request: Request, ctx: RouteContext<"/c/[code]">) {
  const { code } = await ctx.params;
  const home = new URL("/", request.url);
  if (!CODE_RE.test(code)) return NextResponse.redirect(home);

  let target: string | undefined;
  try {
    const pool = await db();
    const { rows } = await pool.query<{ url: string }>(
      `SELECT c.url FROM campaign_links l JOIN campaigns c ON c.id = l.campaign_id WHERE l.code = $1`,
      [code]
    );
    target = rows[0]?.url;
    if (target) {
      // Link previews and crawlers are redirected without counting a click.
      const { isPerson, visitor } = visitorOf(request.headers);
      if (isPerson) await pool.query(`INSERT INTO clicks (code, visitor) VALUES ($1, $2)`, [code, visitor]);
    }
  } catch (err) {
    // Tables not created yet (bot never started) or database down: still send the visitor somewhere.
    console.error("click tracking failed", err);
  }

  const response = NextResponse.redirect(target && /^https?:\/\//i.test(target) ? target : home, 302);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
