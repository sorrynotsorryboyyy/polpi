import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { lang as rootLang } from "next/root-params";
import { connection } from "next/server";
import { defaultLocale, getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { adminOf, guildIcon, managedGuilds } from "@/lib/session";
import { guildDashboard } from "@/lib/dashboard";
import { inviteFor } from "@/lib/bot";
import { DashboardBar, LoginCard, ServerIcon, Tile, fill } from "@/components/dashboard/Parts";
import { SettingsForm } from "@/components/dashboard/SettingsForm";
import { CampaignControl } from "@/components/dashboard/CampaignControl";

export const metadata: Metadata = { title: "Polpi", robots: { index: false, follow: false } };

/** /<lang>/dashboard/<guildId>: one server's results, points, settings and ad control. */
export default async function GuildPage({ params }: PageProps<"/[lang]/dashboard/[guildId]">) {
  const value = await rootLang();
  const locale: Locale = hasLocale(value) ? value : defaultLocale;
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-4 py-6 sm:py-10">
      <Suspense fallback={<div className="h-[32rem] animate-pulse rounded-3xl bg-surface-2" />}>
        <Guild locale={locale} params={params} />
      </Suspense>
    </main>
  );
}

async function Guild({ locale, params }: { locale: Locale; params: PageProps<"/[lang]/dashboard/[guildId]">["params"] }) {
  const { guildId } = await params;
  await connection();
  const dict = getDictionary(locale);
  const t = dict.dashboard;

  const admin = /^\d{5,25}$/.test(guildId) ? await adminOf(guildId) : null;
  if (!admin) {
    const signedIn = await managedGuilds();
    return (
      <>
        <DashboardBar locale={locale} session={signedIn?.session ?? null} dict={t} />
        {signedIn ? (
          <div className="mt-16 text-center">
            <p className="text-lg font-bold">{t.noAccess}</p>
            <Link href={`/${locale}/dashboard`} className="btn btn-primary mt-6 px-6 py-3">{t.back}</Link>
          </div>
        ) : (
          <LoginCard locale={locale} dict={t} next={/^\d{5,25}$/.test(guildId) ? guildId : undefined} />
        )}
      </>
    );
  }

  const data = await guildDashboard(guildId);
  const intl = locale === "fr" ? "fr-FR" : "en-US";
  const num = (n: number) => n.toLocaleString(intl);
  const when = new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });

  const header = (
    <>
      <DashboardBar locale={locale} session={admin.session} dict={t} />
      <Link href={`/${locale}/dashboard`} className="mt-8 inline-block text-sm font-bold text-muted hover:text-fg">{t.back}</Link>
      <div className="mt-3 flex items-center gap-4">
        <ServerIcon name={admin.guild.name} icon={guildIcon(admin.guild)} size="h-16 w-16" />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold sm:text-3xl">{admin.guild.name}</h1>
          {data?.settings.member_count != null && <p className="text-sm text-muted">{fill(t.members, { n: num(data.settings.member_count) })}</p>}
        </div>
      </div>
    </>
  );

  if (!data) {
    return (
      <>
        {header}
        <div className="card mt-8 rounded-3xl border-2 border-border bg-surface p-8 text-center">
          <p className="text-lg font-bold">{t.notInstalled}</p>
          <a href={inviteFor(guildId)} className="btn btn-primary mt-6 px-6 py-3">{t.install}</a>
        </div>
      </>
    );
  }

  const s = data.settings;
  const section = "card mt-6 rounded-3xl border-2 border-border bg-surface p-5 sm:p-7";
  const detail = (d: string | null) => {
    if (!d) return "";
    const [visitors, views] = d.split("/").map(Number);
    return ` (${fill(t.points.detail, { visitors, views })})`;
  };

  return (
    <>
      {header}
      {!s.channel_id && <p className="mt-6 rounded-2xl bg-accent-soft px-4 py-3 text-sm font-bold">{t.notSetUp}</p>}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={t.overview.points} value={num(data.balance)} hint={fill(t.overview.earned, { n: num(data.earned) })} />
        <Tile label={t.overview.posts} value={num(data.total.posts)} hint={fill(t.overview.week, { n: num(data.week.posts) })} />
        <Tile label={t.overview.visitors} value={num(data.total.visitors)} hint={fill(t.overview.week, { n: num(data.week.visitors) })} />
        <Tile label={t.overview.qualified} value={num(data.total.qualified)} hint={fill(t.overview.week, { n: num(data.week.qualified) })} />
      </div>

      <section className={section}>
        <h2 className="text-xl font-bold">{t.settings.title}</h2>
        <SettingsForm
          guildId={guildId}
          initial={{ frequency: s.frequency_hours, theme: s.theme, lang: s.lang === "en" ? "en" : "fr", active: s.active }}
          hasChannel={s.channel_id !== null}
          t={t.settings}
          frequencies={t.frequencies}
          themes={dict.waitlist.themeOptions}
        />
      </section>

      <section className={section}>
        <h2 className="text-xl font-bold">{t.control.title}</h2>
        <CampaignControl guildId={guildId} review={s.review_channel_id !== null} campaigns={data.campaigns} t={t.control} />
      </section>

      <section className={section}>
        <h2 className="text-xl font-bold">{t.points.title}</h2>
        <p className="mt-1 text-sm text-muted">{t.points.rules}</p>
        {data.history.length === 0 ? (
          <p className="mt-4 text-muted">{t.points.none}</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {data.history.map((e, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                <span>
                  <span className={`font-display font-bold ${e.delta > 0 ? "text-octo" : "text-muted"}`}>{e.delta > 0 ? "+" : ""}{e.delta}</span>{" "}
                  {t.points.reasons[e.reason as keyof typeof t.points.reasons] ?? e.reason}
                  <span className="text-muted">{e.reason === "audience" ? detail(e.detail) : e.reason === "admin" && e.detail ? ` (${e.detail})` : ""}</span>
                </span>
                <span className="shrink-0 text-xs text-muted">{when.format(new Date(e.created_at))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
