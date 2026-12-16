import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { lang as rootLang } from "next/root-params";
import { after, connection } from "next/server";
import { defaultLocale, getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { recordVisit, videoCampaign } from "@/lib/watch";
import { visitorOf } from "@/lib/visitor";
import { Logo } from "@/components/Logo";
import { Mascot } from "@/components/Mascot";
import { WatchPlayer } from "@/components/WatchPlayer";

// A sponsored video page is reached from a Discord ad, never from search engines.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** /<lang>/w/<code>: a YouTube or Twitch campaign, watched here so the time really watched can be measured. */
export default async function WatchPage({ params }: PageProps<"/[lang]/w/[code]">) {
  const value = await rootLang();
  const locale: Locale = hasLocale(value) ? value : defaultLocale;
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:py-10">
      <Link href={`/${locale}`} className="inline-flex" aria-label="Polpi">
        <Logo />
      </Link>
      <Suspense fallback={<div className="mt-6 aspect-video w-full animate-pulse rounded-2xl bg-surface-2" />}>
        <Watch params={params} locale={locale} />
      </Suspense>
    </main>
  );
}

async function Watch({ params, locale }: { params: PageProps<"/[lang]/w/[code]">["params"]; locale: Locale }) {
  const { code } = await params;
  await connection();
  const t = getDictionary(locale).watch;
  const campaign = await videoCampaign(code);

  if (!campaign) {
    return (
      <div className="mt-16 text-center">
        <Mascot pose="sit" className="mx-auto h-32 w-32" />
        <h1 className="mt-6 text-2xl font-bold">{t.unavailable}</h1>
        <p className="mt-2 text-muted">{t.unavailableText}</p>
        <Link href={`/${locale}`} className="btn btn-primary mt-6 px-6 py-3">{t.home}</Link>
      </div>
    );
  }

  // Opening this page is the click on the ad, counted like /c/<code> (after the response, never blocking it).
  const who = visitorOf(await headers());
  if (who.isPerson) after(() => recordVisit(code, who.visitor));

  return (
    <article className="card mt-6 rounded-3xl border-2 border-border bg-surface p-4 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">{t.sponsored}</p>
      <h1 className="mt-1 text-xl font-bold sm:text-2xl">{campaign.title}</h1>
      {campaign.author && (
        <p className="text-sm text-muted">
          {t.by} {campaign.author}
        </p>
      )}
      <div className="mt-4">
        <WatchPlayer code={code} platform={campaign.platform} videoId={campaign.video_id} min={campaign.min_watch_seconds} url={campaign.url} t={t} />
      </div>
      <p className="mt-5 whitespace-pre-line text-muted">{campaign.description}</p>
      <p className="mt-6 border-t border-border pt-4 text-xs text-muted">{t.note}</p>
    </article>
  );
}
