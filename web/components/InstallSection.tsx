import type { Dictionary } from "@/dictionaries/fr";
import { BOT_INVITE_URL } from "@/lib/bot";
import { Mascot } from "./Mascot";

/** "Add Polpi to my server": the bot is live, so admins install it directly. */
export function InstallSection({ dict }: { dict: Dictionary }) {
  const t = dict.install;
  return (
    <div className="card rounded-3xl border-2 border-border bg-surface p-6 sm:p-8">
      <ol className="grid gap-4 sm:grid-cols-3">
        {t.steps.map((step, i) => (
          <li key={step.title} className="rounded-2xl bg-surface-2/70 p-4">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-octo font-display text-sm font-bold text-white">
              {i + 1}
            </span>
            <p className="mt-3 font-bold">{step.title}</p>
            <p className="mt-1 text-sm text-muted">{step.text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-col items-center gap-4 text-center">
        <Mascot pose="wave" className="float h-24 w-24" />
        <a href={BOT_INVITE_URL} target="_blank" rel="noopener noreferrer" className="btn btn-primary px-8 py-4 text-lg">
          {t.button}
        </a>
        <p className="max-w-md text-sm text-muted">{t.note}</p>
      </div>
    </div>
  );
}
