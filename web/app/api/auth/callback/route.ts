import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, STATE_COOKIE, signIn } from "@/lib/session";

/** Discord sends the person back here after they accept (or refuse) to sign in. */
export async function GET(request: NextRequest) {
  const { searchParams, origin, protocol } = request.nextUrl;
  let saved: { state?: string; lang?: string; next?: string } = {};
  try {
    saved = JSON.parse(request.cookies.get(STATE_COOKIE)?.value ?? "{}");
  } catch {}
  const lang = saved.lang === "en" ? "en" : "fr";
  const dashboard = `${origin}/${lang}/dashboard`;
  const fail = (reason: string) => {
    const res = NextResponse.redirect(`${dashboard}?error=${reason}`);
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/auth" });
    return res;
  };

  const code = searchParams.get("code");
  if (!code) return fail("cancelled");
  if (!saved.state || saved.state !== searchParams.get("state")) return fail("expired");

  try {
    const session = await signIn(code, origin);
    if (!session) return fail("discord");
    const res = NextResponse.redirect(
      saved.next === "admin" ? `${origin}/${lang}/admin` : saved.next ? `${dashboard}/${saved.next}` : dashboard
    );
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/auth" });
    res.cookies.set(SESSION_COOKIE, session.id, {
      httpOnly: true,
      secure: protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: session.maxAge,
    });
    return res;
  } catch (err) {
    console.error("sign-in failed", err);
    return fail("discord");
  }
}
