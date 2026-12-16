import { fr } from "@/dictionaries/fr";
import { en } from "@/dictionaries/en";

export const locales = ["fr", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

const dictionaries = { fr, en };

export const hasLocale = (value: string): value is Locale =>
  (locales as readonly string[]).includes(value);

export const getDictionary = (locale: Locale) => dictionaries[locale];

export const localeNames: Record<Locale, string> = { fr: "Français", en: "English" };

export const contactEmail =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contact@polpibot.com";
