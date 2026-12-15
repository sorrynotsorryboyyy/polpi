import Link from "next/link";
import type { Dictionary } from "@/dictionaries/fr";
import type { Locale } from "@/lib/i18n";
import { Logo } from "./Logo";

export function Footer({ dict, lang }: { dict: Dictionary; lang: Locale }) {
  return (
    <footer className="border-t border-border/60 py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 text-sm text-muted sm:px-6 md:flex-row md:items-start md:justify-between">
        <div>
          <Logo className="text-fg" />
          <p className="mt-2">{dict.footer.tagline}</p>
          <p className="mt-4 text-xs">{dict.footer.disclaimer}</p>
        </div>
        <nav className="flex gap-6">
          <Link href={`/${lang}/legal`} className="hover:text-fg">{dict.footer.legal}</Link>
          <Link href={`/${lang}/privacy`} className="hover:text-fg">{dict.footer.privacy}</Link>
        </nav>
      </div>
      <p className="mx-auto mt-8 max-w-6xl px-4 text-xs text-muted sm:px-6">© Polpi</p>
    </footer>
  );
}
