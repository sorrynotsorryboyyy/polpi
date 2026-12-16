"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dictionary } from "@/dictionaries/fr";
import { field } from "@/components/WaitlistForm";

type Settings = { frequency: number; theme: string; lang: "fr" | "en"; active: boolean };
type Status = "idle" | "saving" | "saved" | "error";

/** Frequency, niche, ad language and pause, saved for the bot (which reads them at its next post). */
export function SettingsForm({
  guildId,
  initial,
  hasChannel,
  t,
  frequencies,
  themes,
}: {
  guildId: string;
  initial: Settings;
  hasChannel: boolean;
  t: Dictionary["dashboard"]["settings"];
  frequencies: Dictionary["dashboard"]["frequencies"];
  themes: Dictionary["waitlist"]["themeOptions"];
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [status, setStatus] = useState<Status>("idle");
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setStatus("idle");
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    try {
      const res = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "settings", guildId, ...values }),
      });
      if (!res.ok) throw new Error();
      setStatus("saved");
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-bold">
        {t.frequency}
        <select className={field} value={values.frequency} onChange={(e) => set("frequency", Number(e.target.value))}>
          {frequencies.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-bold">
        {t.theme}
        <select className={field} value={values.theme} onChange={(e) => set("theme", e.target.value)}>
          {themes.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-bold">
        {t.lang}
        <select className={field} value={values.lang} onChange={(e) => set("lang", e.target.value as "fr" | "en")}>
          <option value="fr">Français</option>
          <option value="en">English</option>
        </select>
      </label>
      <div className="text-sm font-bold">
        {t.active}
        <label className={`${field} flex cursor-pointer items-center gap-3 ${hasChannel ? "" : "opacity-50"}`}>
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--octo)]"
            checked={values.active}
            disabled={!hasChannel}
            onChange={(e) => set("active", e.target.checked)}
          />
          <span className="font-normal">{values.active ? "✅" : `⏸️ ${t.activeOff}`}</span>
        </label>
      </div>
      <p className="text-xs text-muted sm:col-span-2">{t.channelHint}</p>
      <div className="flex items-center gap-4 sm:col-span-2">
        <button className="btn btn-primary px-6 py-3" disabled={status === "saving"}>
          {status === "saving" ? t.saving : t.save}
        </button>
        {status === "saved" && <span className="text-sm font-bold text-octo">{t.saved}</span>}
        {status === "error" && <span className="text-sm font-bold text-danger">{t.error}</span>}
      </div>
    </form>
  );
}
