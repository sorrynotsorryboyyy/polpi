"use client";

import { useState } from "react";
import type { Dictionary } from "@/dictionaries/fr";
import type { Locale } from "@/lib/i18n";
import { Mascot } from "./Mascot";
import { field } from "./WaitlistForm";

type Status = "idle" | "submitting" | "success" | "invalid" | "error";

/** "I want to advertise" form: collects advertiser leads before payments exist. */
export function AdvertiserForm({ dict, lang }: { dict: Dictionary; lang: Locale }) {
  const t = dict.advertisers;
  const shared = dict.waitlist;
  const [status, setStatus] = useState<Status>("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    const data = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/advertisers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          name: data.get("name"),
          kind: data.get("kind"),
          link: data.get("link"),
          budget: data.get("budget"),
          message: data.get("message"),
          consent: data.get("consent") === "on",
          website: data.get("website"),
          lang,
        }),
      });
      setStatus(res.ok ? "success" : res.status === 400 ? "invalid" : "error");
    } catch {
      setStatus("error");
    }
  }

  if (status === "success") {
    return (
      <div role="status" className="card rounded-3xl border-2 border-octo bg-surface p-8 text-center">
        <Mascot pose="jump" className="float mx-auto h-32 w-32" />
        <p className="mt-4 font-display text-xl font-semibold">{t.success}</p>
      </div>
    );
  }

  const optional = <span className="font-normal text-muted"> ({shared.optional})</span>;

  return (
    <form onSubmit={onSubmit} className="card grid gap-5 rounded-3xl border-2 border-border bg-surface p-6 sm:grid-cols-2 sm:p-8">
      <label className="text-sm font-bold">
        {shared.email}
        <input name="email" type="email" required autoComplete="email" placeholder={shared.emailPlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold">
        {t.name}
        <input name="name" required maxLength={100} autoComplete="organization" placeholder={t.namePlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold">
        {t.kind}
        <select name="kind" required defaultValue="" className={field}>
          <option value="" disabled>{shared.choose}</option>
          {t.kindOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-bold">
        {t.budget}
        <select name="budget" required defaultValue="" className={field}>
          <option value="" disabled>{shared.choose}</option>
          {t.budgetOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-bold sm:col-span-2">
        {t.link}
        {optional}
        <input name="link" type="url" maxLength={300} placeholder={t.linkPlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold sm:col-span-2">
        {t.message}
        {optional}
        <textarea name="message" rows={3} maxLength={1000} placeholder={t.messagePlaceholder} className={field} />
      </label>

      {/* Honeypot, hidden from humans */}
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <label className="flex items-start gap-3 text-sm text-muted sm:col-span-2">
        <input name="consent" type="checkbox" required className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
        <span>
          {t.consent}{" "}
          <a href={`/${lang}/privacy`} className="underline hover:text-fg">{shared.privacyLink}</a>
        </span>
      </label>

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={status === "submitting"}
          className="btn btn-primary w-full px-6 py-3.5 text-lg disabled:opacity-60"
        >
          {status === "submitting" ? shared.submitting : t.submit}
        </button>
        {(status === "invalid" || status === "error") && (
          <p role="alert" className="mt-3 text-center text-sm text-danger">
            {status === "invalid" ? shared.errors.invalid : shared.errors.generic}
          </p>
        )}
      </div>
    </form>
  );
}
