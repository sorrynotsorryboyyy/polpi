import { NextResponse } from "next/server";
import { ownerSession } from "@/lib/owner";
import { sameOrigin } from "@/lib/dashboard";
import {
  adjustPoints,
  approveFree,
  approvePromo,
  createCampaign,
  rejectFree,
  rejectPromo,
  setCampaignActive,
  setGuildActive,
  updateCampaign,
  validCampaign,
} from "@/lib/superadmin";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const id = (v: unknown) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
const guild = (v: unknown) => (typeof v === "string" && /^\d{5,25}$/.test(v) ? v : null);

/**
 * POST { action, … } from the Polpi team's admin space. Only for the Discord accounts in OWNER_ID.
 *   request   { kind: "free" | "promo", id, decision: "approve" | "reject" }
 *   campaign  { id?, …fields }       creates (no id) or changes a campaign
 *   campaignActive { id, active }
 *   guildActive    { guildId, active }
 *   points         { guildId, delta, note }
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "origin" }, 403);
  if (!(await ownerSession())) return json({ error: "forbidden" }, 403);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "invalid" }, 400);

  switch (body.action) {
    case "request": {
      const rid = id(body.id);
      const approve = body.decision === "approve";
      if (!rid || (!approve && body.decision !== "reject")) break;
      if (body.kind === "free") {
        const done = approve ? await approveFree(rid) : await rejectFree(rid);
        return done ? json({ ok: true, ...done }) : json({ error: "already" }, 409);
      }
      if (body.kind === "promo") {
        const done = approve ? await approvePromo(rid) : await rejectPromo(rid);
        return done ? json({ ok: true, ...done }) : json({ error: "already" }, 409);
      }
      break;
    }
    case "campaign": {
      const input = validCampaign(body);
      if (!input) break;
      if (body.id == null) return json({ ok: true, id: await createCampaign(input) });
      const cid = id(body.id);
      if (!cid) break;
      return (await updateCampaign(cid, input)) ? json({ ok: true }) : json({ error: "missing" }, 404);
    }
    case "campaignActive": {
      const cid = id(body.id);
      if (!cid || typeof body.active !== "boolean") break;
      return (await setCampaignActive(cid, body.active)) ? json({ ok: true }) : json({ error: "missing" }, 404);
    }
    case "guildActive": {
      const gid = guild(body.guildId);
      if (!gid || typeof body.active !== "boolean") break;
      return (await setGuildActive(gid, body.active)) ? json({ ok: true }) : json({ error: "missing" }, 404);
    }
    case "points": {
      const gid = guild(body.guildId);
      const delta = Number(body.delta);
      const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 100) : null;
      if (!gid || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000) break;
      return (await adjustPoints(gid, delta, note)) ? json({ ok: true }) : json({ error: "balance" }, 409);
    }
  }
  return json({ error: "invalid" }, 400);
}
