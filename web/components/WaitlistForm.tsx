"use client";

import { useState } from "react";
import type { Dictionary } from "@/dictionaries/fr";
import type { Locale } from "@/lib/i18n";
import { Mascot } from "./Mascot";

type Status = "idle" | "submitting" | "success" | "invalid" | "invite" | "error";

export const field =
  "mt-1.5 w-full rounded-2xl border-2 border-border bg-bg px-4 py-3 text-base font-normal outline-none transition focus:border-octo";

export function WaitlistForm({ dict, lang }: { dict: Dictionary; lang: Locale }) {
  const t = dict.waitlist;
  const [status, setStatus] = useState<Status>("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    const data = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          discordUser: data.get("discordUser"),
          serverName: data.get("serverName"),
          serverInvite: data.get("serverInvite"),
          theme: data.get("theme"),
          consent: data.get("consent") === "on",
          website: data.get("website"),
          lang,
        }),
      });
      if (res.ok) return setStatus("success");
      const body = await res.json().catch(() => null);
      setStatus(res.status === 400 ? (body?.error === "invite" ? "invite" : "invalid") : "error");
    } catch {
      setStatus("error");
    }
  }

  if (status === "success") {
    return (
      <div role="status" className="card rounded-3xl border-2 border-octo bg-surface p-8 text-center">
        <Mascot pose="wave" className="float mx-auto h-32 w-32" />
        <p className="mt-4 font-display text-xl font-semibold">{t.success}</p>
      </div>
    );
  }

  const optional = <span className="font-normal text-muted"> ({t.optional})</span>;

  return (
    <form onSubmit={onSubmit} className="card grid gap-5 rounded-3xl border-2 border-border bg-surface p-6 sm:grid-cols-2 sm:p-8">
      <label className="text-sm font-bold">
        {t.email}
        <input name="email" type="email" required autoComplete="email" placeholder={t.emailPlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold">
        {t.discord}
        {optional}
        <input name="discordUser" maxLength={64} placeholder={t.discordPlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold">
        {t.serverName}
        <input name="serverName" required maxLength={100} placeholder={t.serverNamePlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold">
        {t.invite}
        <input name="serverInvite" type="url" required maxLength={200} placeholder={t.invitePlaceholder} className={field} />
        <span className="mt-1 block text-xs font-normal text-muted">{t.inviteHint}</span>
      </label>
      <label className="text-sm font-bold sm:col-span-2">
        {t.theme}
        <select name="theme" required defaultValue="" className={field}>
          <option value="" disabled>{t.choose}</option>
          {t.themeOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>

      {/* Honeypot, hidden from humans */}
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <label className="flex items-start gap-3 text-sm text-muted sm:col-span-2">
        <input name="consent" type="checkbox" required className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
        <span>
          {t.consent}{" "}
          <a href={`/${lang}/privacy`} className="underline hover:text-fg">{t.privacyLink}</a>
        </span>
      </label>

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={status === "submitting"}
          className="btn btn-primary w-full px-6 py-3.5 text-lg disabled:opacity-60"
        >
          {status === "submitting" ? t.submitting : t.submit}
        </button>
        {(status === "invalid" || status === "invite" || status === "error") && (
          <p role="alert" className="mt-3 text-center text-sm text-danger">
            {t.errors[status === "error" ? "generic" : status]}
          </p>
        )}
      </div>
    </form>
  );
}
