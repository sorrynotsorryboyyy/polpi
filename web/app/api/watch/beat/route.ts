import { NextResponse } from "next/server";
import { beat } from "@/lib/watch";

/** POST /api/watch/beat { id, position, visible }: sent by the watch page every few seconds while it is open. */
export async function POST(request: Request) {
  let body: { id?: unknown; position?: unknown; visible?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const id = typeof body.id === "string" && /^[A-Za-z0-9_-]{20,40}$/.test(body.id) ? body.id : null;
  const position = typeof body.position === "number" && Number.isFinite(body.position) ? body.position : NaN;
  if (!id || !(position >= 0 && position < 86_400)) return NextResponse.json({ error: "invalid" }, { status: 400 });

  try {
    const result = await beat(id, { position, visible: body.visible === true });
    if (!result) return NextResponse.json({ error: "expired" }, { status: 410 });
    return NextResponse.json(result);
  } catch (err) {
    console.error("watch beat failed", err);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
