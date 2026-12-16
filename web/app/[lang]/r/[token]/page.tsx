import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { lang as rootLang } from "next/root-params";
import { connection } from "next/server";
import { defaultLocale, getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { getReport, type Report } from "@/lib/report";
import { Logo } from "@/components/Logo";
import { Mascot } from "@/components/Mascot";

// Private page: only people with the link see it, never search engines.
export const metadata: Metadata = { robots: { index: false, follow: false } };

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/** /<lang>/r/<token>: an advertiser's private, live results for one campaign. */
export default async function ReportPage({ params }: PageProps<"/[lang]/r/[token]">) {
  const value = await rootLang();
  const locale: Locale = hasLocale(value) ? value : defaultLocale;
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:py-10">
      <Link href={`/${locale}`} className="inline-flex" aria-label="Polpi">
        <Logo />
      </Link>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-3xl bg-surface-2" />}>
        <Results params={params} locale={locale} />
      </Suspense>
    </main>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2/70 p-4">
      <p className="text-sm font-bold text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function statusOf(r: Report) {
  if (r.max_posts !== null && r.posts >= r.max_posts) return "done" as const;
  return r.active ? ("running" as const) : ("paused" as const);
}

async function Results({ params, locale }: { params: PageProps<"/[lang]/r/[token]">["params"]; locale: Locale }) {
  const { token } = await params;
  await connection(); // Live figures: read at every visit.
  const t = getDictionary(locale).report;
  const r = await getReport(token);

  if (!r) {
    return (
      <div className="mt-16 text-center">
        <Mascot pose="sit" className="mx-auto h-32 w-32" />
        <h1 className="mt-6 text-2xl font-bold">{t.notFound}</h1>
        <p className="mt-2 text-muted">{t.notFoundText}</p>
        <Link href={`/${locale}`} className="btn btn-primary mt-6 px-6 py-3">{t.cta}</Link>
      </div>
    );
  }

  const intl = locale === "fr" ? "fr-FR" : "en-US";
  const num = (n: number) => n.toLocaleString(intl);
  const day = new Intl.DateTimeFormat(intl, { dateStyle: "long", timeZone: "Europe/Paris" });
  const moment = new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });
  const status = statusOf(r);
  const pill = { running: "bg-octo text-white", done: "bg-brand-soft text-brand", paused: "bg-surface-2 text-muted" }[status];
  const isVideo = r.video_id !== null && r.min_watch_seconds !== null;

  return (
    <article className="card mt-6 rounded-3xl border-2 border-border bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{t.label}</p>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${pill}`}>{t[status]}</span>
      </div>
      <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{r.title}</h1>
      <p className="mt-1 text-sm text-muted">
        {r.author ? `${r.author} · ` : ""}
        {fill(t.since, { date: day.format(new Date(r.created_at)) })}
      </p>

      {r.max_posts !== null && (
        <div className="mt-6">
          <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
            <div className="h-full rounded-full bg-octo" style={{ width: `${Math.min(1, r.posts / r.max_posts) * 100}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted">
            {num(r.posts)} {t.posts.toLowerCase()} {fill(t.postsOf, { max: num(r.max_posts) })}
          </p>
        </div>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Tile label={t.posts} value={num(r.posts)} />
        <Tile label={t.servers} value={num(r.servers)} />
        <Tile label={t.reach} value={num(r.reach)} hint={t.reachHint} />
        <Tile label={t.clicks} value={num(r.clicks)} />
        <Tile label={t.visitors} value={num(r.visitors)} />
        {isVideo && (
          <>
            <Tile label={t.qualified} value={num(r.qualified)} hint={fill(t.qualifiedHint, { min: r.min_watch_seconds! })} />
            <Tile label={t.avgWatch} value={`${num(r.avg_watch)} s`} />
          </>
        )}
      </div>

      <p className="mt-6 text-sm text-muted">
        {r.last_post_at ? fill(t.lastPost, { date: moment.format(new Date(r.last_post_at)) }) : t.none}
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <a href={r.url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary px-5 py-2.5">
          {t.open}
        </a>
      </div>
      <p className="mt-6 border-t border-border pt-4 text-xs text-muted">{t.private}</p>
    </article>
  );
}
