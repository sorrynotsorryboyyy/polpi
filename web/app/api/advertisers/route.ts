import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fr } from "@/dictionaries/fr";
import { hasLocale } from "@/lib/i18n";

const KINDS = fr.advertisers.kindOptions.map((o) => o.value);
const BUDGETS = fr.advertisers.budgetOptions.map((o) => o.value);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;

const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/** POST /api/advertisers: an advertiser asks to be contacted. A second request updates their details. */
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
  const link = str(body.link, 300) || null;
  const budget = str(body.budget, 20);
  const message = str(body.message, 1000) || null;
  const lang = str(body.lang, 5);

  const valid =
    EMAIL_RE.test(email) &&
    name.length > 0 &&
    KINDS.includes(kind) &&
    BUDGETS.includes(budget) &&
    (!link || URL_RE.test(link)) &&
    hasLocale(lang) &&
    body.consent === true;

  if (!valid) return NextResponse.json({ error: "invalid" }, { status: 400 });

  try {
    const pool = await db();
    await pool.query(
      `INSERT INTO advertisers (email, name, kind, link, budget, message, lang)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (email) DO UPDATE SET
         name = EXCLUDED.name, kind = EXCLUDED.kind, budget = EXCLUDED.budget, lang = EXCLUDED.lang,
         link = COALESCE(EXCLUDED.link, advertisers.link),
         message = COALESCE(EXCLUDED.message, advertisers.message), updated_at = now()`,
      [email, name, kind, link, budget, message, lang]
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("advertiser insert failed", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
