import type { Dictionary } from "@/dictionaries/fr";
import { Mascot, MascotHead } from "./Mascot";
import type { Locale } from "@/lib/i18n";
import { NetworkStats } from "./NetworkStats";

export function Hero({ dict, lang }: { dict: Dictionary; lang: Locale }) {
  const h = dict.hero;
  return (
    <section className="relative overflow-hidden">
      {/* Decorative bubbles */}
      <div className="pointer-events-none absolute -left-24 top-24 h-64 w-64 rounded-full bg-brand-soft opacity-70 blur-2xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-72 w-72 rounded-full bg-accent-soft opacity-70 blur-2xl" aria-hidden="true" />

      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-16 px-4 pb-24 pt-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border-2 border-border bg-surface px-3 py-1 text-sm font-semibold text-muted">
            <span className="h-2.5 w-2.5 rounded-full bg-octo" aria-hidden="true" />
            {h.badge}
          </span>
          <h1 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            {h.title}{" "}
            <span className="relative inline-block text-brand">
              {h.titleAccent}
              <svg viewBox="0 0 200 12" className="absolute -bottom-2 left-0 h-3 w-full" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 9 Q50 2 100 7 T198 5" stroke="var(--accent)" strokeWidth="4" fill="none" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <p className="mt-7 max-w-xl text-lg text-muted">{h.subtitle}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#advertisers" className="btn btn-primary px-7 py-3.5 text-lg">
              {h.primary}
            </a>
            <a href="#partners" className="btn btn-secondary px-7 py-3.5 text-lg">
              {h.secondary}
            </a>
          </div>
          <NetworkStats dict={dict} lang={lang} variant="tiles" className="mt-8" />
        </div>

        {/* Illustration: the octopus floats next to a sponsored post the bot publishes */}
        <div className="relative pt-16" aria-hidden="true">
          <svg viewBox="0 0 300 120" className="absolute -top-2 left-0 w-3/4 text-border" fill="none">
            <path d="M10 110 Q120 -20 250 70" stroke="currentColor" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
          </svg>
          <Mascot pose="wave" className="float absolute -top-8 right-4 z-10 h-28 w-28 sm:h-32 sm:w-32" />

          <div className="card relative rounded-3xl border-2 border-border bg-surface p-5">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-soft">
                <MascotHead className="h-8 w-8" />
              </div>
              <div>
                <div className="font-display font-semibold">
                  Polpi <span className="ml-1 rounded-md bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">BOT</span>
                </div>
                <div className="text-xs text-muted">{h.preview.channel}</div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border-l-4 border-octo bg-surface-2 p-4">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-muted">{h.preview.author}</span>
                <span className="rounded-full bg-accent-soft px-2 py-0.5 font-bold text-fg">{h.preview.sponsored}</span>
              </div>
              <div className="mt-2 font-display font-semibold">{h.preview.title}</div>
              <p className="mt-1 text-sm text-muted">{h.preview.desc}</p>
              {/* Fake video thumbnail */}
              <div className="relative mt-3 grid aspect-video place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-[#5b8def] via-[#7ed6a5] to-[#f9d56e]">
                <div className="absolute bottom-0 h-1/3 w-full bg-[#6b4f2a]/70" />
                <div className="absolute bottom-1/3 left-[12%] h-10 w-10 bg-[#3f8f3a]" />
                <div className="absolute bottom-1/3 left-[24%] h-6 w-6 bg-[#4fa84a]" />
                <div className="absolute bottom-1/3 right-[16%] h-14 w-8 bg-[#3f8f3a]" />
                <span className="relative grid h-12 w-12 place-items-center rounded-full bg-[var(--ink)]/75 text-xl text-white">▶</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-[11px] text-muted">{h.preview.footer}</span>
                <span className="shrink-0 rounded-full bg-accent px-3 py-1.5 font-display text-xs font-semibold text-accent-fg">
                  {h.preview.cta}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
