import Link from "next/link";
import type { Dictionary } from "@/dictionaries/fr";
import type { Locale } from "@/lib/i18n";
import type { Session } from "@/lib/session";
import { Logo } from "@/components/Logo";
import { Mascot } from "@/components/Mascot";
import { isOwner } from "@/lib/owner";

export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/** Top bar of the dashboard pages: logo, and the signed-in person with a sign-out button. */
export function DashboardBar({ locale, session, dict }: { locale: Locale; session: Session | null; dict: Dictionary["dashboard"] }) {
  const avatar = session?.avatar ? `https://cdn.discordapp.com/avatars/${session.userId}/${session.avatar}.png?size=64` : null;
  return (
    <div className="flex items-center justify-between gap-4">
      <Link href={`/${locale}`} className="inline-flex" aria-label="Polpi">
        <Logo />
      </Link>
      {session && (
        <div className="flex items-center gap-3">
          {isOwner(session.userId) && (
            <Link href={`/${locale}/admin`} className="rounded-full bg-octo px-3 py-1 text-xs font-bold text-white">Admin</Link>
          )}
          {avatar && <img src={avatar} alt="" className="h-8 w-8 rounded-full" />}
          <span className="hidden text-sm font-bold sm:inline">{session.username}</span>
          <form action={`/api/auth/logout?lang=${locale}`} method="post">
            <button className="text-sm font-bold text-muted underline-offset-4 hover:text-fg hover:underline">{dict.logout}</button>
          </form>
        </div>
      )}
    </div>
  );
}

/** Shown when nobody is signed in. */
export function LoginCard({ locale, dict, error, next }: { locale: Locale; dict: Dictionary["dashboard"]; error?: string; next?: string }) {
  const message = error && error in dict.errors ? dict.errors[error as keyof typeof dict.errors] : null;
  const href = `/api/auth/login?lang=${locale}${next ? `&next=${next}` : ""}`;
  return (
    <div className="card mx-auto mt-12 max-w-lg rounded-3xl border-2 border-border bg-surface p-8 text-center">
      <Mascot pose="wave" className="mx-auto h-28 w-28" />
      <h1 className="mt-4 text-2xl font-bold sm:text-3xl">{dict.login.title}</h1>
      <p className="mt-3 text-muted">{dict.login.text}</p>
      {message && <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-2 text-sm font-bold">{message}</p>}
      <a href={href} className="btn btn-primary mt-6 px-6 py-3">
        {dict.login.button}
      </a>
      <p className="mt-4 text-xs text-muted">{dict.login.privacy}</p>
    </div>
  );
}

export function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2/70 p-4">
      <p className="text-sm font-bold text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function ServerIcon({ name, icon, size = "h-12 w-12" }: { name: string; icon: string | null; size?: string }) {
  return icon ? (
    <img src={icon} alt="" className={`${size} shrink-0 rounded-2xl`} />
  ) : (
    <span className={`${size} grid shrink-0 place-items-center rounded-2xl bg-brand-soft font-display text-lg font-bold text-brand`}>
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}
