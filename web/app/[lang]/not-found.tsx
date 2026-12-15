import Link from "next/link";
import { lang } from "next/root-params";
import { defaultLocale, getDictionary, hasLocale } from "@/lib/i18n";
import { Mascot } from "@/components/Mascot";

export default async function NotFound() {
  const value = await lang();
  const locale = hasLocale(value) ? value : defaultLocale;
  const t = getDictionary(locale).notFound;
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-4 text-center">
      <Mascot pose="jump" className="float h-40 w-40" />
      <h1 className="mt-6 text-3xl font-bold sm:text-4xl">{t.title}</h1>
      <p className="mt-3 text-lg text-muted">{t.text}</p>
      <Link href={`/${locale}`} className="btn btn-primary mt-8 px-7 py-3.5 text-lg">
        {t.home}
      </Link>
    </main>
  );
}
