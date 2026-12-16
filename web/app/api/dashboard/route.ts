import { NextResponse } from "next/server";
import { adminOf } from "@/lib/session";
import { automaticMode, decide, guildDashboard, sameOrigin, saveSettings, validSettings } from "@/lib/dashboard";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST { guildId, action, … } from the dashboard:
 *   settings  { frequency, theme, lang, active }
 *   automatic  back to automatic mode
 *   review    { campaignId, status: "approved" | "rejected" }
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "origin" }, 403);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const guildId = typeof body?.guildId === "string" ? body.guildId : "";
  if (!/^\d{5,25}$/.test(guildId)) return json({ error: "invalid" }, 400);

  const admin = await adminOf(guildId);
  if (!admin) return json({ error: "forbidden" }, 403);
  if (!(await guildDashboard(guildId))) return json({ error: "not-installed" }, 404);

  if (body?.action === "settings") {
    const settings = validSettings(body);
    if (!settings) return json({ error: "invalid" }, 400);
    await saveSettings(guildId, settings);
    return json({ ok: true });
  }
  if (body?.action === "automatic") {
    await automaticMode(guildId);
    return json({ ok: true });
  }
  if (body?.action === "review") {
    const campaignId = Number(body.campaignId);
    const status = body.status;
    if (!Number.isInteger(campaignId) || (status !== "approved" && status !== "rejected")) return json({ error: "invalid" }, 400);
    if (!(await decide(guildId, campaignId, status, admin.session.userId))) return json({ error: "invalid" }, 400);
    return json({ ok: true });
  }
  return json({ error: "invalid" }, 400);
}
