"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { field } from "@/components/WaitlistForm";

/** Sends one change to /api/admin, then reloads the page's data. */
function useAdmin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(body: Record<string, unknown>, refresh = true) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const reasons: Record<string, string> = {
          already: "Déjà traité (peut-être depuis Discord).",
          balance: "Pas assez de points sur ce serveur.",
          invalid: "Un champ est vide ou incorrect.",
          forbidden: "Session expirée : reconnecte-toi.",
          missing: "Introuvable.",
        };
        setError(reasons[String(data.error)] ?? "Erreur, réessaie.");
        return null;
      }
      if (refresh) router.refresh();
      return data;
    } catch {
      setError("Erreur réseau, réessaie.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { send, busy, error, refresh: () => router.refresh() };
}

/** A button that sends one action (accept, refuse, pause…), with an optional confirmation. */
export function ActionButton({
  body,
  label,
  variant = "secondary",
  confirm,
  done,
}: {
  body: Record<string, unknown>;
  label: string;
  variant?: "primary" | "secondary" | "danger";
  confirm?: string;
  /** Message shown after success, with {email} / {report} from the answer. */
  done?: string;
}) {
  const { send, busy, error, refresh } = useAdmin();
  const [message, setMessage] = useState<string | null>(null);
  const style = {
    primary: "btn btn-primary",
    secondary: "btn btn-secondary",
    danger: "btn rounded-2xl border-2 border-danger bg-transparent text-danger",
  }[variant];
  if (message) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2 rounded-2xl bg-brand-soft px-3 py-2 text-sm font-bold">
        <span className="break-all">{message}</span>
        <button className="underline" onClick={refresh}>OK</button>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        className={`${style} px-3 py-1.5 text-sm`}
        disabled={busy}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          // With a message (email to warn, results link), the page is not reloaded at once so it stays readable.
          const data = await send(body, !done);
          if (data && done) {
            const report = data.reportToken ? `${location.origin}/${data.lang === "en" ? "en" : "fr"}/r/${data.reportToken}` : "";
            setMessage(done.replace("{email}", String(data.email ?? "")).replace("{report}", report));
          }
        }}
      >
        {busy ? "…" : label}
      </button>
      {error && <span className="text-xs font-bold text-danger">{error}</span>}
    </span>
  );
}

export type CampaignValues = {
  id?: number;
  title: string;
  description: string;
  url: string;
  image_url: string;
  author: string;
  button_label: string;
  theme: string;
  max_posts: string;
  min_watch_seconds: string;
};

const EMPTY: CampaignValues = {
  title: "", description: "", url: "", image_url: "", author: "", button_label: "", theme: "", max_posts: "", min_watch_seconds: "",
};

/** Creates a campaign (no initial values) or changes one. */
export function CampaignEditor({
  initial,
  themes,
  label,
}: {
  initial?: CampaignValues;
  themes: { value: string; label: string }[];
  label: string;
}) {
  const { send, busy, error } = useAdmin();
  const [values, setValues] = useState<CampaignValues>(initial ?? EMPTY);
  const [saved, setSaved] = useState(false);
  const set = (key: keyof CampaignValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    setSaved(false);
  };
  const isVideo = /youtu\.?be|twitch\.tv/i.test(values.url);

  return (
    <details className="group">
      <summary className="btn btn-secondary inline-flex cursor-pointer list-none px-3 py-1.5 text-sm">{label}</summary>
      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = await send({ action: "campaign", ...values, id: initial?.id ?? null });
          if (data) {
            setSaved(true);
            if (!initial) setValues(EMPTY);
          }
        }}
      >
        <label className="text-sm font-bold sm:col-span-2">
          Titre
          <input className={field} required maxLength={200} value={values.title} onChange={set("title")} />
        </label>
        <label className="text-sm font-bold sm:col-span-2">
          Texte de l'annonce
          <textarea className={`${field} min-h-28`} required maxLength={1000} value={values.description} onChange={set("description")} />
        </label>
        <label className="text-sm font-bold">
          Lien (YouTube et Twitch deviennent des vidéos)
          <input className={field} required type="url" maxLength={500} value={values.url} onChange={set("url")} />
        </label>
        <label className="text-sm font-bold">
          Image (facultatif)
          <input className={field} type="url" maxLength={500} value={values.image_url} onChange={set("image_url")} />
        </label>
        <label className="text-sm font-bold">
          Annonceur affiché (facultatif)
          <input className={field} maxLength={100} value={values.author} onChange={set("author")} />
        </label>
        <label className="text-sm font-bold">
          Texte du bouton (facultatif)
          <input className={field} maxLength={40} value={values.button_label} onChange={set("button_label")} />
        </label>
        <label className="text-sm font-bold">
          Thème ciblé
          <select className={field} value={values.theme} onChange={set("theme")}>
            <option value="">Tous les serveurs</option>
            {themes.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-bold">
          Affichages max (vide = illimité)
          <input className={field} type="number" min={1} max={100000} value={values.max_posts} onChange={set("max_posts")} />
        </label>
        {isVideo && (
          <label className="text-sm font-bold">
            Durée d'une vue qualifiée
            <select className={field} value={values.min_watch_seconds} onChange={set("min_watch_seconds")}>
              <option value="">30 s (par défaut)</option>
              {[10, 20, 30, 60].map((s) => (
                <option key={s} value={s}>{s} s</option>
              ))}
            </select>
          </label>
        )}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button className="btn btn-primary px-5 py-2.5" disabled={busy}>{busy ? "…" : initial ? "Enregistrer" : "Créer la campagne"}</button>
          {saved && <span className="text-sm font-bold text-octo">{initial ? "Enregistré." : "Campagne créée."}</span>}
          {error && <span className="text-sm font-bold text-danger">{error}</span>}
        </div>
      </form>
    </details>
  );
}

/** Gives or takes Polpi points from a server. */
export function PointsForm({ guildId }: { guildId: string }) {
  const { send, busy, error } = useAdmin();
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send({ action: "points", guildId, delta: Number(delta), note })) {
          setDelta("");
          setNote("");
          setSaved(true);
        }
      }}
    >
      <input
        className={`${field} !mt-0 !w-24 !px-3 !py-1.5 text-sm`}
        type="number"
        required
        placeholder="+10 / -5"
        aria-label="Points"
        value={delta}
        onChange={(e) => {
          setDelta(e.target.value);
          setSaved(false);
        }}
      />
      <input
        className={`${field} !mt-0 !w-40 !px-3 !py-1.5 text-sm`}
        maxLength={100}
        placeholder="Raison (visible)"
        aria-label="Raison"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <button className="btn btn-secondary px-3 py-1.5 text-sm" disabled={busy}>{busy ? "…" : "Appliquer"}</button>
      {saved && <span className="text-xs font-bold text-octo">Fait.</span>}
      {error && <span className="text-xs font-bold text-danger">{error}</span>}
    </form>
  );
}
