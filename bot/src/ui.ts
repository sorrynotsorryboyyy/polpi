import { EmbedBuilder } from "discord.js";

/** Public website (always online): hosts the icon used in messages and the "add Polpi" page. */
export const PUBLIC_URL = (process.env.PUBLIC_URL ?? "https://polpibot.com").replace(/\/$/, "");

/** The advertiser's private results page for a campaign. */
export const reportUrl = (token: string, lang = "fr") => `${PUBLIC_URL}/${lang === "en" ? "en" : "fr"}/r/${token}`;
export const ICON_URL = `${PUBLIC_URL}/brand/polpi-icon.png`;

export const COLORS = {
  brand: 0x8b5cf6, // octopus violet
  success: 0x22c55e,
  warning: 0xf59e0b,
  error: 0xef4444,
} as const;

type Tone = keyof typeof COLORS;

/** A Polpi-branded card for command replies. */
export function card(title: string, description?: string, tone: Tone = "brand") {
  const embed = new EmbedBuilder()
    .setColor(COLORS[tone])
    .setAuthor({ name: "Polpi", iconURL: ICON_URL })
    .setTitle(title);
  if (description) embed.setDescription(description);
  return embed;
}

