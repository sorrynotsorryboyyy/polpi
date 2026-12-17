import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { lang as rootLang } from "next/root-params";
import { connection } from "next/server";
import { defaultLocale, getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { currentSession } from "@/lib/session";
import { isOwner } from "@/lib/owner";
import { FREE_MAX_POSTS, allCampaigns, allGuilds, overview, pendingRequests, type AdminCampaign } from "@/lib/superadmin";
import { DashboardBar, LoginCard, Tile } from "@/components/dashboard/Parts";
import { ActionButton, CampaignEditor, PointsForm, type CampaignValues } from "@/components/admin/AdminTools";

export const metadata: Metadata = { title: "Polpi · Admin", robots: { index: false, follow: false } };

/** /<lang>/admin: the Polpi team's admin space (Discord accounts in OWNER_ID only). In French, for the team. */
export default async function AdminPage() {
  const value = await rootLang();
  const locale: Locale = hasLocale(value) ? value : defaultLocale;
  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-6 sm:py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-surface-2" />}>
        <Admin locale={locale} />
      </Suspense>
    </main>
  );
}

const section = "card mt-6 rounded-3xl border-2 border-border bg-surface p-5 sm:p-7";
const pill = "inline-block rounded-full px-2.5 py-0.5 text-xs font-bold";

async function Admin({ locale }: { locale: Locale }) {
  await connection();
  const dict = getDictionary(locale);
  const session = await currentSession();
  if (!session) {
    return (
      <>
        <DashboardBar locale={locale} session={null} dict={dict.dashboard} />
        <LoginCard locale={locale} dict={dict.dashboard} next="admin" />
      </>
    );
  }
  if (!isOwner(session.userId)) {
    return (
      <>
        <DashboardBar locale={locale} session={session} dict={dict.dashboard} />
        <p className="mt-16 text-center text-lg font-bold">Cet espace est réservé à l'équipe Polpi.</p>
      </>
    );
  }

  const [o, requests, campaigns, guilds] = await Promise.all([overview(), pendingRequests(), allCampaigns(), allGuilds()]);
  const themes = dict.waitlist.themeOptions;
  const themeLabel = (t: string | null) => (t ? themes.find((o) => o.value === t)?.label ?? t : "Tous les serveurs");
  const num = (n: number) => n.toLocaleString("fr-FR");
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });
  const pendingCount = requests.free.length + requests.promo.length;

  return (
    <>
      <DashboardBar locale={locale} session={session} dict={dict.dashboard} />
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Espace admin</h1>
          <p className="text-sm text-muted">Tout le réseau Polpi. Visible seulement avec ton compte Discord.</p>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm font-bold">
          <a href="#demandes" className="btn btn-secondary px-3 py-1.5">Demandes{pendingCount ? ` (${pendingCount})` : ""}</a>
          <a href="#campagnes" className="btn btn-secondary px-3 py-1.5">Campagnes</a>
          <a href="#serveurs" className="btn btn-secondary px-3 py-1.5">Serveurs</a>
          <a href="#exports" className="btn btn-secondary px-3 py-1.5">Exports</a>
        </nav>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Serveurs actifs" value={num(o.activeServers)} hint={`${num(o.servers)} installés · ${num(o.left)} partis`} />
        <Tile label="Membres touchés" value={num(o.reach)} hint="sur les serveurs actifs" />
        <Tile label="Campagnes en cours" value={num(o.activeCampaigns)} hint={`${num(o.campaigns)} au total · ${num(o.freeLeft)} gratuites restantes`} />
        <Tile label="À décider" value={num(o.pending)} hint="demandes en attente" />
        <Tile label="Publications (7 j)" value={num(o.posts7)} />
        <Tile label="Visiteurs uniques (7 j)" value={num(o.visitors7)} />
        <Tile label="Vues qualifiées (7 j)" value={num(o.qualified7)} hint={`${num(o.flagged7)} vues suspectes écartées`} />
        <Tile label="Points en circulation" value={num(o.points)} hint={`${num(o.waitlist)} inscrits · ${num(o.advertisers)} annonceurs`} />
      </div>

      <section id="demandes" className={section}>
        <h2 className="text-xl font-bold">Demandes à décider</h2>
        <p className="mt-1 text-sm text-muted">
          Les mêmes que dans tes messages privés Discord : décider ici ou là-bas revient au même.
        </p>
        {pendingCount === 0 && <p className="mt-4 text-muted">Rien en attente.</p>}
        <ul className="mt-4 grid gap-3">
          {requests.free.map((r) => (
            <li key={`f${r.id}`} className="rounded-2xl border-2 border-border p-4">
              <p className="text-xs font-bold text-muted">
                Campagne gratuite #{r.id} · {r.name} · <a className="underline" href={`mailto:${r.email}`}>{r.email}</a> · {themeLabel(r.theme)} · {date.format(new Date(r.created_at))}
              </p>
              <Ad title={r.title} description={r.description} url={r.url} image={r.image_url} />
              <div className="mt-3 flex flex-wrap gap-2">
                <ActionButton
                  body={{ action: "request", kind: "free", id: r.id, decision: "approve" }}
                  label={`Accepter (${FREE_MAX_POSTS} affichages)`}
                  variant="primary"
                  done="Acceptée. Préviens {email} et envoie-lui ses résultats : {report}"
                />
                <ActionButton
                  body={{ action: "request", kind: "free", id: r.id, decision: "reject" }}
                  label="Refuser"
                  variant="danger"
                  confirm="Refuser cette campagne ? La place gratuite redevient disponible."
                  done="Refusée. Tu peux expliquer pourquoi à {email}."
                />
              </div>
            </li>
          ))}
          {requests.promo.map((r) => (
            <li key={`p${r.id}`} className="rounded-2xl border-2 border-border p-4">
              <p className="text-xs font-bold text-muted">
                /promouvoir #{r.id} · {r.guild_name ?? r.guild_id} · {r.points} points = {r.points} affichages · {themeLabel(r.theme)} · {date.format(new Date(r.created_at))}
              </p>
              <Ad title={r.title} description={r.description} url={r.url} image={r.image_url} />
              <div className="mt-3 flex flex-wrap gap-2">
                <ActionButton
                  body={{ action: "request", kind: "promo", id: r.id, decision: "approve" }}
                  label="Accepter"
                  variant="primary"
                  done="Acceptée. Polpi prévient l'admin du serveur sur Discord."
                />
                <ActionButton
                  body={{ action: "request", kind: "promo", id: r.id, decision: "reject" }}
                  label="Refuser (points rendus)"
                  variant="danger"
                  confirm={`Refuser et rendre ${r.points} points à ce serveur ?`}
                  done="Refusée, points rendus. Polpi prévient l'admin du serveur."
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="campagnes" className={section}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Campagnes ({campaigns.length})</h2>
        </div>
        <div className="mt-3">
          <CampaignEditor themes={themes} label="＋ Nouvelle campagne" />
        </div>
        {campaigns.length === 0 && <p className="mt-4 text-muted">Aucune campagne pour l'instant.</p>}
        <ul className="mt-4 grid gap-3">
          {campaigns.map((c) => (
            <CampaignRow key={c.id} c={c} locale={locale} themes={themes} themeLabel={themeLabel} num={num} />
          ))}
        </ul>
      </section>

      <section id="serveurs" className={section}>
        <h2 className="text-xl font-bold">Serveurs ({guilds.length})</h2>
        <p className="mt-1 text-sm text-muted">Mettre en pause arrête les pubs sur un serveur ; le bot y reste.</p>
        {guilds.length === 0 && <p className="mt-4 text-muted">Polpi n'est encore sur aucun serveur.</p>}
        <ul className="mt-4 grid gap-3">
          {guilds.map((g) => {
            const state = !g.channel_id ? ["À configurer", "bg-accent-soft"] : g.active ? ["Actif", "bg-octo text-white"] : ["En pause", "bg-surface-2 text-muted"];
            return (
              <li key={g.guild_id} className="rounded-2xl border-2 border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">
                      {g.name ?? g.guild_id} <span className={`${pill} ${state[1]}`}>{state[0]}</span>
                      {g.review && <span className={`${pill} ml-1 bg-surface-2`}>Validation manuelle</span>}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {g.member_count != null ? `${num(g.member_count)} membres · ` : ""}{themeLabel(g.theme)} · {g.lang.toUpperCase()} · arrivé le {date.format(new Date(g.joined_at))}
                      {g.last_post_at ? ` · dernière pub le ${date.format(new Date(g.last_post_at))}` : ""}
                    </p>
                    <p className="mt-1 text-sm">
                      <b>{num(g.balance)}</b> points · {num(g.posts)} publications · {num(g.visitors)} visiteurs · {num(g.qualified)} vues qualifiées
                      {g.flagged ? <span className="text-danger"> · {num(g.flagged)} vues suspectes</span> : null}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/${locale}/dashboard/${g.guild_id}`} className="btn btn-secondary px-3 py-1.5 text-sm">Ouvrir</Link>
                    {g.channel_id && (
                      <ActionButton
                        body={{ action: "guildActive", guildId: g.guild_id, active: !g.active }}
                        label={g.active ? "Mettre en pause" : "Relancer"}
                        confirm={g.active ? `Arrêter les pubs sur ${g.name ?? "ce serveur"} ?` : undefined}
                      />
                    )}
                  </div>
                </div>
                <div className="mt-3">
                  <PointsForm guildId={g.guild_id} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section id="exports" className={section}>
        <h2 className="text-xl font-bold">Exports</h2>
        <p className="mt-1 text-sm text-muted">Fichiers CSV, lisibles dans Excel.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a className="btn btn-secondary px-4 py-2 text-sm" href="/api/waitlist/export">Serveurs inscrits ({num(o.waitlist)})</a>
          <a className="btn btn-secondary px-4 py-2 text-sm" href="/api/advertisers/export">Annonceurs ({num(o.advertisers)})</a>
        </div>
      </section>
    </>
  );
}

function Ad({ title, description, url, image }: { title: string; description: string; url: string; image: string | null }) {
  return (
    <div className="mt-2 flex gap-3">
      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        <p className="mt-1 whitespace-pre-line text-sm">{description}</p>
        <a href={url} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-sm text-octo underline">{url}</a>
      </div>
      {image && <img src={image} alt="" className="h-20 w-28 shrink-0 rounded-xl object-cover" />}
    </div>
  );
}

function CampaignRow({
  c,
  locale,
  themes,
  themeLabel,
  num,
}: {
  c: AdminCampaign;
  locale: Locale;
  themes: { value: string; label: string }[];
  themeLabel: (t: string | null) => string;
  num: (n: number) => string;
}) {
  const finished = c.max_posts !== null && c.posts >= c.max_posts;
  const state = finished ? ["Terminée", "bg-surface-2 text-muted"] : c.active ? ["En cours", "bg-octo text-white"] : ["En pause", "bg-accent-soft"];
  const source = { free: "Gratuite (site)", promo: "/promouvoir", team: "Équipe Polpi" }[c.source];
  const initial: CampaignValues = {
    id: c.id,
    title: c.title,
    description: c.description,
    url: c.url,
    image_url: c.image_url ?? "",
    author: c.author ?? "",
    button_label: c.button_label ?? "",
    theme: c.theme ?? "",
    max_posts: c.max_posts?.toString() ?? "",
    min_watch_seconds: c.min_watch_seconds?.toString() ?? "",
  };
  return (
    <li className="rounded-2xl border-2 border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">
            #{c.id} {c.title} <span className={`${pill} ${state[1]}`}>{state[0]}</span>
            {c.platform && <span className={`${pill} ml-1 bg-surface-2`}>{c.platform === "twitch" ? "Twitch" : "YouTube"}</span>}
          </p>
          <p className="mt-1 text-xs text-muted">
            {source}{c.source_name ? ` · ${c.source_name}` : ""}{c.email ? ` · ${c.email}` : ""} · {themeLabel(c.theme)}
          </p>
          <p className="mt-1 text-sm">
            {num(c.posts)}{c.max_posts ? ` / ${num(c.max_posts)}` : ""} affichages · {num(c.servers)} serveurs · {num(c.visitors)} visiteurs
            {c.platform ? ` · ${num(c.qualified)} vues qualifiées` : ""}
            {c.flagged ? <span className="text-danger"> · {num(c.flagged)} suspectes</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/${locale}/r/${c.report_token}`} target="_blank" className="btn btn-secondary px-3 py-1.5 text-sm">Résultats</a>
          {!finished && (
            <ActionButton
              body={{ action: "campaignActive", id: c.id, active: !c.active }}
              label={c.active ? "Mettre en pause" : "Relancer"}
              confirm={c.active ? `Arrêter la diffusion de « ${c.title} » ?` : undefined}
            />
          )}
        </div>
      </div>
      <div className="mt-3">
        <CampaignEditor initial={initial} themes={themes} label="Modifier" />
      </div>
    </li>
  );
}
