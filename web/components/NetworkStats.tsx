"use client";

import { useEffect, useState } from "react";
import type { Dictionary } from "@/dictionaries/fr";
import type { Locale } from "@/lib/i18n";

// Hide the stats until at least this many servers have joined.
const MIN = Number(process.env.NEXT_PUBLIC_STATS_MIN ?? 1);

type Stats = { servers: number; members: number };

/** "{servers} servers · {members} members" in the network, as big tiles or one inline line. */
export function NetworkStats({
  dict,
  lang,
  variant = "inline",
  className = "",
}: {
  dict: Dictionary;
  lang: Locale;
  variant?: "tiles" | "inline";
  className?: string;
}) {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d && typeof d.servers === "number" && typeof d.members === "number") setStats(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (stats === null || stats.servers < MIN) return null;

  const plural = new Intl.PluralRules(lang);
  const label = (forms: { one: string; other: string }, n: number) =>
    plural.select(n) === "one" ? forms.one : forms.other;
  const items = [
    { value: stats.servers, label: label(dict.stats.servers, stats.servers) },
    { value: stats.members, label: label(dict.stats.members, stats.members) },
  ];

  if (variant === "tiles") {
    return (
      <div className={className}>
        <dl className="flex flex-wrap gap-3">
          {items.map((it) => (
            <div key={it.label} className="card rounded-2xl border-2 border-border bg-surface px-5 py-3">
              <dd className="font-display text-3xl font-bold text-brand">{it.value.toLocaleString(lang)}</dd>
              <dt className="text-sm font-semibold text-muted">{it.label}</dt>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-muted">{dict.stats.caption}</p>
      </div>
    );
  }

  return (
    <p className={`flex flex-wrap items-center gap-x-2 text-sm font-semibold text-muted ${className}`}>
      <span aria-hidden="true">🐙</span>
      {items.map((it, i) => (
        <span key={it.label}>
          {i > 0 && <span aria-hidden="true">· </span>}
          <span className="font-display text-base font-bold text-brand">{it.value.toLocaleString(lang)}</span> {it.label}
        </span>
      ))}
    </p>
  );
}
