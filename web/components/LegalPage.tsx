import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { contactEmail } from "@/lib/i18n";
import { Logo } from "./Logo";

export function LegalPage({
  lang,
  title,
  back,
  body,
}: {
  lang: Locale;
  title: string;
  back: string;
  body: string[][];
}) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <Link href={`/${lang}`} aria-label="Polpi">
        <Logo />
      </Link>
      <p className="mt-8">
        <Link href={`/${lang}`} className="text-sm text-muted hover:text-fg">{back}</Link>
      </p>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">{title}</h1>
      <div className="mt-8 space-y-6">
        {body.map(([heading, text]) => (
          <section key={heading}>
            <h2 className="font-semibold">{heading}</h2>
            <p className="mt-1 text-muted">{text.replace("{email}", contactEmail)}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
