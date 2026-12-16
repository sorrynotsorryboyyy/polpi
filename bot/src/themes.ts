import type { Lang } from "./i18n.ts";

/** Same niches as the website's sign-up form (web/dictionaries/fr.ts → waitlist.themeOptions). */
export const THEMES = [
  { value: "gaming", fr: "Gaming", en: "Gaming" },
  { value: "minecraft", fr: "Minecraft", en: "Minecraft" },
  { value: "dev", fr: "Développement / Tech", en: "Development / Tech" },
  { value: "sport", fr: "Sport", en: "Sports" },
  { value: "music", fr: "Musique", en: "Music" },
  { value: "art", fr: "Art & design", en: "Art & design" },
  { value: "anime", fr: "Anime & manga", en: "Anime & manga" },
  { value: "study", fr: "Études", en: "Study" },
  { value: "finance", fr: "Crypto & finance", en: "Crypto & finance" },
  { value: "roleplay", fr: "Roleplay", en: "Roleplay" },
  { value: "politics", fr: "Politique & actualité", en: "Politics & news" },
  { value: "creator", fr: "Créateur de contenu", en: "Content creator" },
  { value: "other", fr: "Autre", en: "Other" },
] as const;

export const themeLabel = (value: string | null, lang: Lang = "fr") =>
  value === null
    ? lang === "fr" ? "Tous les thèmes" : "All niches"
    : THEMES.find((t) => t.value === value)?.[lang] ?? value;

export const FREQUENCIES = [
  { hours: 1, fr: "Toutes les heures", en: "Every hour" },
  { hours: 3, fr: "Toutes les 3 heures", en: "Every 3 hours" },
  { hours: 6, fr: "Toutes les 6 heures", en: "Every 6 hours" },
  { hours: 12, fr: "Toutes les 12 heures", en: "Every 12 hours" },
  { hours: 24, fr: "Une fois par jour", en: "Once a day" },
  { hours: 48, fr: "Tous les 2 jours", en: "Every 2 days" },
  { hours: 168, fr: "Une fois par semaine", en: "Once a week" },
] as const;

export const frequencyLabel = (hours: number, lang: Lang = "fr") =>
  FREQUENCIES.find((f) => f.hours === hours)?.[lang] ?? (lang === "fr" ? `Toutes les ${hours} h` : `Every ${hours} h`);
