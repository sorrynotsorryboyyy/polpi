"use client";

import { useEffect, useState } from "react";
import type { Dictionary } from "@/dictionaries/fr";
import type { Locale } from "@/lib/i18n";
import { Mascot } from "./Mascot";
import { field } from "./WaitlistForm";

type Status = "idle" | "submitting" | "success" | "invalid" | "exists" | "image" | "error";
type Slots = { left: number; total: number };

/** Free campaign form: the advertiser writes their ad, the Polpi team reviews it before it goes live. */
export function AdvertiserForm({ dict, lang }: { dict: Dictionary; lang: Locale }) {
  const t = dict.advertisers;
  const shared = dict.waitlist;
  const [status, setStatus] = useState<Status>("idle");
  const [slots, setSlots] = useState<Slots | null>(null);

  useEffect(() => {
    fetch("/api/campaigns")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Slots | null) => data && setSlots(data))
      .catch(() => {});
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    const data = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          name: data.get("name"),
          kind: data.get("kind"),
          title: data.get("title"),
          description: data.get("description"),
          url: data.get("url"),
          image: data.get("image"),
          theme: data.get("theme"),
          consent: data.get("consent") === "on",
          website: data.get("website"),
          lang,
        }),
      });
      if (res.ok) return setStatus("success");
      if (res.status === 409) return setStatus("exists");
      if (res.status === 400) {
        const { error } = await res.json().catch(() => ({ error: "invalid" }));
        return setStatus(error === "image" ? "image" : "invalid");
      }
      setStatus("error");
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
  const errors = { invalid: shared.errors.invalid, exists: t.errors.exists, image: t.errors.image, error: shared.errors.generic } as const;

  return (
    <form onSubmit={onSubmit} className="card grid gap-5 rounded-3xl border-2 border-border bg-surface p-6 sm:grid-cols-2 sm:p-8">
      {slots && (
        <p className="rounded-2xl bg-brand-soft px-4 py-3 text-center text-sm font-bold sm:col-span-2">
          {slots.left > 0 ? (
            <>
              🎁 <span className="text-lg">{slots.left}</span> {t.slots.left} {slots.total}
            </>
          ) : (
            t.slots.full
          )}
        </p>
      )}
      <label className="text-sm font-bold">
        {shared.email}
        <input name="email" type="email" required autoComplete="email" placeholder={shared.emailPlaceholder} className={field} />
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
        {t.name}
        <input name="name" required maxLength={100} autoComplete="organization" placeholder={t.namePlaceholder} className={field} />
        <span className="mt-1 block text-xs font-normal text-muted">{t.namehint}</span>
      </label>
      <label className="text-sm font-bold">
        {t.theme}
        <select name="theme" defaultValue="" className={field}>
          <option value="">{t.themeAll}</option>
          {shared.themeOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-bold sm:col-span-2">
        {t.adTitle}
        <input name="title" required maxLength={200} placeholder={t.adTitlePlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold sm:col-span-2">
        {t.description}
        <textarea name="description" required rows={4} maxLength={1000} placeholder={t.descriptionPlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold">
        {t.link}
        <input name="url" type="url" required maxLength={500} placeholder={t.linkPlaceholder} className={field} />
      </label>
      <label className="text-sm font-bold">
        {t.image}
        {optional}
        <input name="image" type="url" maxLength={500} placeholder={t.imagePlaceholder} className={field} />
        <span className="mt-1 block text-xs font-normal text-muted">{t.imageHint}</span>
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
        {(status === "invalid" || status === "exists" || status === "image" || status === "error") && (
          <p role="alert" className="mt-3 text-center text-sm text-danger">{errors[status]}</p>
        )}
      </div>
    </form>
  );
}
