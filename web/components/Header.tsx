import Link from "next/link";
import type { Dictionary } from "@/dictionaries/fr";
import type { Locale } from "@/lib/i18n";
import { Logo } from "./Logo";
import { LangSwitch } from "./LangSwitch";

export function Header({ dict, lang }: { dict: Dictionary; lang: Locale }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-bg/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href={`/${lang}`} aria-label="Polpi">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
          <a href="#advertisers" className="hover:text-fg">{dict.nav.advertisers}</a>
          <a href="#partners" className="hover:text-fg">{dict.nav.partners}</a>
          <a href="#faq" className="hover:text-fg">{dict.nav.faq}</a>
          <Link href={`/${lang}/dashboard`} className="font-bold text-octo hover:text-fg">{dict.nav.dashboard}</Link>
        </nav>
        <div className="flex items-center gap-3">
          <Link href={`/${lang}/dashboard`} className="text-sm font-bold text-octo md:hidden">{dict.nav.dashboard}</Link>
          <LangSwitch lang={lang} label={dict.footer.language} />
          <a
            href="#partners"
            className="btn btn-primary px-4 py-2 text-sm"
          >
            {dict.nav.cta}
          </a>
        </div>
      </div>
    </header>
  );
}
