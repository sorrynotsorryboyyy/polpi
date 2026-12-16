import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, signOut } from "@/lib/session";
import { sameOrigin } from "@/lib/dashboard";

/** Signs out (form POST from the dashboard) and goes back to the home page. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  await signOut();
  const lang = request.nextUrl.searchParams.get("lang") === "en" ? "en" : "fr";
  const res = NextResponse.redirect(`${request.nextUrl.origin}/${lang}`, 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
