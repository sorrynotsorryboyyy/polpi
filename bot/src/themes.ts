/** Same niches as the website's sign-up form (web/dictionaries/fr.ts → waitlist.themeOptions). */
export const THEMES = [
  { value: "gaming", label: "Gaming" },
  { value: "minecraft", label: "Minecraft" },
  { value: "dev", label: "Développement / Tech" },
  { value: "sport", label: "Sport" },
  { value: "music", label: "Musique" },
  { value: "art", label: "Art & design" },
  { value: "anime", label: "Anime & manga" },
  { value: "study", label: "Études" },
  { value: "finance", label: "Crypto & finance" },
  { value: "roleplay", label: "Roleplay" },
  { value: "creator", label: "Créateur de contenu" },
  { value: "other", label: "Autre" },
] as const;

export const themeLabel = (value: string | null) =>
  value === null ? "Tous les thèmes" : THEMES.find((t) => t.value === value)?.label ?? value;

export const FREQUENCIES = [
  { hours: 1, label: "Toutes les heures" },
  { hours: 3, label: "Toutes les 3 heures" },
  { hours: 6, label: "Toutes les 6 heures" },
  { hours: 12, label: "Toutes les 12 heures" },
  { hours: 24, label: "Une fois par jour" },
  { hours: 48, label: "Tous les 2 jours" },
  { hours: 168, label: "Une fois par semaine" },
] as const;

export const frequencyLabel = (hours: number) =>
  FREQUENCIES.find((f) => f.hours === hours)?.label ?? `Toutes les ${hours} h`;
