import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

const CODE_RE = /^[A-Za-z0-9]{6,16}$/;
// Link previews and crawlers aren't people: redirect them without counting a click.
const NOT_A_PERSON = /bot|crawl|spider|preview|slurp|facebookexternalhit|embed/i;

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
      const agent = request.headers.get("user-agent") ?? "";
      if (!NOT_A_PERSON.test(agent)) {
        // Unique visitors are counted from a one-way fingerprint, never the raw IP address.
        const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
        const visitor = createHash("sha256")
          .update(`${ip}|${agent}|${process.env.CLICK_SALT ?? process.env.ADMIN_TOKEN ?? ""}`)
          .digest("hex")
          .slice(0, 32);
        await pool.query(`INSERT INTO clicks (code, visitor) VALUES ($1, $2)`, [code, visitor]);
      }
    }
  } catch (err) {
    // Tables not created yet (bot never started) or database down: still send the visitor somewhere.
    console.error("click tracking failed", err);
  }

  const response = NextResponse.redirect(target && /^https?:\/\//i.test(target) ? target : home, 302);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
