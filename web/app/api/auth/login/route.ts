import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { STATE_COOKIE, authorizeUrl } from "@/lib/session";
import { hasLocale } from "@/lib/i18n";

/** /api/auth/login?lang=fr&next=<guildId>: sends the person to Discord to sign in. */
export function GET(request: NextRequest) {
  const lang = request.nextUrl.searchParams.get("lang") ?? "";
  const next = request.nextUrl.searchParams.get("next") ?? "";
  const state = randomBytes(16).toString("base64url");
  const response = NextResponse.redirect(authorizeUrl(request.nextUrl.origin, state));
  // Checked on the way back (protects against forged sign-in links), with where to land after.
  response.cookies.set(STATE_COOKIE, JSON.stringify({ state, lang: hasLocale(lang) ? lang : "fr", next: /^\d{5,25}$/.test(next) || next === "admin" ? next : "" }), {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 600,
  });
  return response;
}
