import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { HowItWorks, Points, Themes, Features, Faq } from "@/components/Sections";
import { WaitlistForm } from "@/components/WaitlistForm";
import { AdvertiserForm } from "@/components/AdvertiserForm";
import { Footer } from "@/components/Footer";
import { NetworkStats } from "@/components/NetworkStats";

function FormSection({
  id,
  title,
  subtitle,
  tinted,
  children,
}: {
  id: string;
  title: string;
  subtitle: string;
  tinted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`scroll-mt-20 py-20 ${tinted ? "bg-surface-2/60" : ""}`}>
      <div className="relative mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
          <p className="mt-3 text-lg text-muted">{subtitle}</p>
        </div>
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = getDictionary(lang);

  return (
    <>
      <Header dict={dict} lang={lang} />
      <main>
        <Hero dict={dict} lang={lang} />
        <HowItWorks dict={dict} />
        <Points dict={dict} />
        <Features dict={dict} />
        <Themes dict={dict} />
        <FormSection id="advertisers" title={dict.advertisers.title} subtitle={dict.advertisers.subtitle}>
          <NetworkStats dict={dict} lang={lang} className="-mt-4 mb-8 justify-center" />
          <AdvertiserForm dict={dict} lang={lang} />
        </FormSection>
        <FormSection id="partners" title={dict.waitlist.title} subtitle={dict.waitlist.subtitle} tinted>
          <WaitlistForm dict={dict} lang={lang} />
        </FormSection>
        <Faq dict={dict} />
      </main>
      <Footer dict={dict} lang={lang} />
    </>
  );
}
