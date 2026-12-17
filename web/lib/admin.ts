import "server-only";
import { timingSafeEqual } from "node:crypto";
import { ownerSession } from "./owner";

/** True when the request carries ?token=ADMIN_TOKEN, or comes from the Polpi team signed in with Discord. */
export async function authorized(request: Request) {
  if (await ownerSession()) return true;
  const token = new URL(request.url).searchParams.get("token");
  const expected = process.env.ADMIN_TOKEN;
  if (!expected || !token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const csvCell = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString() : String(v ?? "");
  // Quote every cell and neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** A downloadable CSV (with BOM, so Excel reads UTF-8) of the given columns. */
export function csvResponse(filename: string, header: string[], rows: Record<string, unknown>[]) {
  const lines = [header.join(","), ...rows.map((r) => header.map((h) => csvCell(r[h])).join(","))];
  return new Response("﻿" + lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
