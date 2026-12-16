import { NextResponse } from "next/server";
import { startSession, verifyHuman, videoCampaign } from "@/lib/watch";
import { visitorOf } from "@/lib/visitor";

/**
 * POST /api/watch/start { code, token }: the visitor pressed play on a video campaign.
 * The Turnstile token proves a human is there; the session then measures the time really watched.
 */
export async function POST(request: Request) {
  let body: { code?: unknown; token?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code : "";
  const token = typeof body.token === "string" ? body.token.slice(0, 4096) : "";

  const who = visitorOf(request.headers);
  if (!who.isPerson) return NextResponse.json({ error: "robot" }, { status: 403 });

  try {
    const campaign = await videoCampaign(code);
    if (!campaign) return NextResponse.json({ error: "not-found" }, { status: 404 });
    if (!(await verifyHuman(token, who.ip))) return NextResponse.json({ error: "human" }, { status: 403 });
    const id = await startSession(campaign, code, who.visitor, who.ipHash);
    return NextResponse.json({ id, min: campaign.min_watch_seconds });
  } catch (err) {
    console.error("watch start failed", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
