import { NextResponse, connection } from "next/server";
import { db } from "@/lib/db";
import { FREE_SLOTS, freeSlotsLeft } from "@/lib/campaigns";
import { fr } from "@/dictionaries/fr";
import { hasLocale } from "@/lib/i18n";
import { isImageUrl } from "@/lib/image";

const KINDS = fr.advertisers.kindOptions.map((o) => o.value);
const THEMES = fr.waitlist.themeOptions.map((o) => o.value);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;

const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/** GET /api/campaigns: how many free campaigns are still open. */
export async function GET() {
  await connection();
  try {
    return NextResponse.json({ left: await freeSlotsLeft(), total: FREE_SLOTS });
  } catch (err) {
    console.error("free slots lookup failed", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}

/**
 * POST /api/campaigns: an advertiser sends their free campaign.
 * It waits for review: the bot sends it to the Polpi team on Discord, who accept or reject it.
 * One request per email.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  // Honeypot: real users never fill this hidden field.
  if (str(body.website, 200)) return NextResponse.json({ ok: true });

  const email = str(body.email, 254).toLowerCase();
  const name = str(body.name, 100);
  const kind = str(body.kind, 20);
  const title = str(body.title, 200);
  const description = str(body.description, 1000);
  const url = str(body.url, 500);
  const image = str(body.image, 500) || null;
  const theme = str(body.theme, 20) || null;
  const lang = str(body.lang, 5);

  const valid =
    EMAIL_RE.test(email) &&
    name.length > 0 &&
    KINDS.includes(kind) &&
    title.length > 0 &&
    description.length > 0 &&
    URL_RE.test(url) &&
    (!image || URL_RE.test(image)) &&
    (!theme || THEMES.includes(theme)) &&
    hasLocale(lang) &&
    body.consent === true;

  if (!valid) return NextResponse.json({ error: "invalid" }, { status: 400 });
  // Discord can only show a link to the image file itself, not to a web page.
  if (image && !(await isImageUrl(image))) return NextResponse.json({ error: "image" }, { status: 400 });

  try {
    const pool = await db();
    const { rowCount } = await pool.query(
      `INSERT INTO campaign_requests (email, name, kind, title, description, url, image_url, theme, lang)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (email) DO NOTHING`,
      [email, name, kind, title, description, url, image, theme, lang]
    );
    if (!rowCount) return NextResponse.json({ error: "exists" }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("campaign request insert failed", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
