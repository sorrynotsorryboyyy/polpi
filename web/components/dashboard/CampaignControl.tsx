"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dictionary } from "@/dictionaries/fr";
import type { GuildCampaign } from "@/lib/dashboard";

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/** The campaigns of the server's niche, with Accept / Refuse, and the switch back to automatic mode. */
export function CampaignControl({
  guildId,
  review,
  campaigns,
  t,
}: {
  guildId: string;
  review: boolean;
  campaigns: GuildCampaign[];
  t: Dictionary["dashboard"]["control"];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);

  async function send(key: string, body: Record<string, unknown>) {
    setBusy(key);
    setError(false);
    try {
      const res = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guildId, ...body }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-3">
      <p className="text-sm">{review ? t.review : t.auto}</p>
      {review ? (
        <button
          className="btn btn-secondary mt-3 px-4 py-2 text-sm"
          disabled={busy !== null}
          onClick={() => send("mode", { action: "automatic" })}
        >
          {t.toAuto}
        </button>
      ) : (
        <p className="mt-1 text-xs text-muted">{t.toReview}</p>
      )}
      {error && <p className="mt-3 text-sm font-bold text-danger">{t.error}</p>}

      {campaigns.length === 0 ? (
        <p className="mt-5 text-muted">{t.empty}</p>
      ) : (
        <ul className="mt-5 divide-y divide-border">
          {campaigns.map((c) => {
            const state = !c.available ? "ended" : c.status ?? (review ? "pending" : "auto");
            const pill = {
              approved: "bg-octo text-white",
              rejected: "bg-accent-soft",
              pending: "bg-brand-soft text-brand",
              auto: "bg-surface-2 text-muted",
              ended: "bg-surface-2 text-muted",
            }[state];
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    <span className="text-muted">#{c.id}</span> {c.title}
                    {c.platform && <span className="ml-1">{c.platform === "twitch" ? "🔴" : "▶️"}</span>}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {c.author ? `${c.author} · ` : ""}
                    <a href={c.url} target="_blank" rel="noopener noreferrer nofollow" className="underline-offset-2 hover:underline">{c.url}</a>
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{fill(t.stats, { posts: c.posts, visitors: c.visitors, qualified: c.qualified })}</p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${pill}`}>{t.status[state]}</span>
                {c.available && (
                  <div className="flex gap-2">
                    <button
                      className="btn btn-secondary px-3 py-1.5 text-sm"
                      disabled={busy !== null || c.status === "approved"}
                      onClick={() => send(`a${c.id}`, { action: "review", campaignId: c.id, status: "approved" })}
                    >
                      ✅ {t.accept}
                    </button>
                    <button
                      className="btn btn-secondary px-3 py-1.5 text-sm"
                      disabled={busy !== null || c.status === "rejected"}
                      onClick={() => send(`r${c.id}`, { action: "review", campaignId: c.id, status: "rejected" })}
                    >
                      ✖️ {t.refuse}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
