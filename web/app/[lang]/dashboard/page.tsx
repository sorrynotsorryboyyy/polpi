import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { lang as rootLang } from "next/root-params";
import { connection } from "next/server";
import { defaultLocale, getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { guildIcon, managedGuilds } from "@/lib/session";
import { installedGuilds } from "@/lib/dashboard";
import { inviteFor } from "@/lib/bot";
import { DashboardBar, LoginCard, ServerIcon, fill } from "@/components/dashboard/Parts";

export const metadata: Metadata = { title: "Polpi", robots: { index: false, follow: false } };

/** /<lang>/dashboard: the servers the signed-in admin manages, with and without Polpi. */
export default async function DashboardPage({ searchParams }: PageProps<"/[lang]/dashboard">) {
  const value = await rootLang();
  const locale: Locale = hasLocale(value) ? value : defaultLocale;
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-4 py-6 sm:py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-surface-2" />}>
        <Servers locale={locale} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Servers({ locale, searchParams }: { locale: Locale; searchParams: PageProps<"/[lang]/dashboard">["searchParams"] }) {
  await connection();
  const t = getDictionary(locale).dashboard;
  const data = await managedGuilds();
  if (!data) {
    const { error } = await searchParams;
    return (
      <>
        <DashboardBar locale={locale} session={null} dict={t} />
        <LoginCard locale={locale} dict={t} error={typeof error === "string" ? error : undefined} />
      </>
    );
  }

  const installed = await installedGuilds(data.guilds.map((g) => g.id));
  // Servers with Polpi first, then by name.
  const guilds = [...data.guilds].sort((a, b) => Number(installed.has(b.id)) - Number(installed.has(a.id)) || a.name.localeCompare(b.name));

  return (
    <>
      <DashboardBar locale={locale} session={data.session} dict={t} />
      <h1 className="mt-8 text-3xl font-bold">{fill(t.hello, { name: data.session.username })}</h1>
      <h2 className="mt-8 text-xl font-bold">{t.servers}</h2>
      <p className="text-sm text-muted">{t.serversHint}</p>
      {guilds.length === 0 && <p className="mt-6 text-muted">{t.none}</p>}
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {guilds.map((g) => {
          const settings = installed.get(g.id);
          const state = !settings ? "missing" : !settings.channel_id ? "setup" : settings.active ? "active" : "paused";
          const pill = { active: "bg-octo text-white", paused: "bg-surface-2 text-muted", setup: "bg-accent-soft", missing: "bg-surface-2 text-muted" }[state];
          return (
            <li key={g.id} className="card flex items-center gap-3 rounded-3xl border-2 border-border bg-surface p-4">
              <ServerIcon name={g.name} icon={guildIcon(g)} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{g.name}</p>
                <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${pill}`}>{t.state[state]}</span>
              </div>
              {settings ? (
                <Link href={`/${locale}/dashboard/${g.id}`} className="btn btn-primary shrink-0 px-4 py-2 text-sm">{t.manage}</Link>
              ) : (
                <a href={inviteFor(g.id)} className="btn btn-secondary shrink-0 px-4 py-2 text-sm">{t.install}</a>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
