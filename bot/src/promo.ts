import {
  ActionRowBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ChatInputCommandInteraction,
  type ModalSubmitInteraction,
} from "discord.js";
import { adMessage } from "./ads.ts";
import { count, texts, type Lang } from "./i18n.ts";
import { isImageUrl } from "./image.ts";
import { card } from "./ui.ts";
import { getGuild } from "./store.ts";
import { videoFields } from "./video.ts";
import {
  DAILY_AUDIENCE_CAP,
  DAILY_POINTS_CAP,
  MIN_MEMBERS,
  POINTS_PER_VIEW,
  POINTS_PER_VISITOR,
  MIN_PROMO_POINTS,
  POINTS_PER_POST,
  balance,
  createPromoRequest,
  pointsSummary,
} from "./points.ts";

const URL_RE = /^https?:\/\/\S+\.\S+$/i;

const warn = (title: string, text: string) => card(`⚠️ ${title}`, text, "warning");

/** /points: the server's balance and latest movements. */
export async function pointsCommand(i: ChatInputCommandInteraction<"cached">, lang: Lang) {
  const t = texts[lang].points;
  const { balance: total, earned, recent } = await pointsSummary(i.guildId);
  // Audience rows keep "visitors/views": shown as "(3 visitors, 1 qualified view)".
  const detailOf = (detail: string | null) => {
    if (!detail) return "";
    const [visitors, views] = detail.split("/").map(Number);
    const parts = [visitors ? count(lang, visitors, t.visitors) : "", views ? count(lang, views, t.views) : ""].filter(Boolean);
    return parts.length ? ` (${parts.join(", ")})` : "";
  };
  const lines = recent.map(
    (e) => `\`${e.delta > 0 ? "+" : ""}${e.delta}\` ${t.reasons[e.reason]}${e.reason === "admin" ? (e.detail ? ` (${e.detail})` : "") : detailOf(e.detail)} · <t:${Math.floor(new Date(e.created_at).getTime() / 1000)}:R>`
  );
  const embed = card(`🐙 ${t.title(i.guild.name)}`, t.how({
    visitor: POINTS_PER_VISITOR, view: POINTS_PER_VIEW, post: POINTS_PER_POST,
    postCap: DAILY_POINTS_CAP, minMembers: MIN_MEMBERS, audienceCap: DAILY_AUDIENCE_CAP,
  })).addFields(
    { name: t.balance, value: `**${count(lang, total, t.unit)}**`, inline: true },
    { name: t.earned, value: count(lang, earned, t.unit), inline: true },
    { name: t.recent, value: lines.join("\n") || t.none },
  );
  return i.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

/** /promouvoir points: checks the balance, then opens a form for the ad itself. */
export async function promoteCommand(i: ChatInputCommandInteraction<"cached">, lang: Lang) {
  const t = texts[lang];
  const points = i.options.getInteger("points", true);
  const guild = await getGuild(i.guildId);
  if (!guild?.channel_id) {
    return i.reply({ embeds: [warn(t.notSetUp.title, t.notSetUp.text)], flags: MessageFlags.Ephemeral });
  }
  const total = await balance(i.guildId);
  if (total < points) {
    return i.reply({
      embeds: [warn(t.promo.notEnoughTitle, t.promo.notEnough(count(lang, total, t.points.unit), Math.max(points, MIN_PROMO_POINTS)))],
      flags: MessageFlags.Ephemeral,
    });
  }

  const input = (id: string, label: string, style: TextInputStyle, max: number, required = true) =>
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max).setRequired(required)
    );
  const modal = new ModalBuilder()
    .setCustomId(`promo:${points}`)
    .setTitle(t.promo.modal)
    .addComponents(
      input("title", t.promo.title, TextInputStyle.Short, 200),
      input("description", t.promo.description, TextInputStyle.Paragraph, 1000),
      input("url", t.promo.url, TextInputStyle.Short, 500),
      input("image", t.promo.image, TextInputStyle.Short, 500, false),
    );
  return i.showModal(modal);
}

/** The /promouvoir form was sent: sets the points aside and sends the campaign for review. */
export async function promoteSubmit(i: ModalSubmitInteraction<"cached">, lang: Lang) {
  const t = texts[lang];
  const points = Number(i.customId.split(":")[1]);
  const title = i.fields.getTextInputValue("title").trim();
  const description = i.fields.getTextInputValue("description").trim();
  const url = i.fields.getTextInputValue("url").trim();
  const image = i.fields.getTextInputValue("image").trim() || null;

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (!URL_RE.test(url)) return i.editReply({ embeds: [warn(t.promo.invalidTitle, t.promo.badUrl)] });
  if (image && !(URL_RE.test(image) && (await isImageUrl(image, 5000)))) {
    return i.editReply({ embeds: [warn(t.promo.invalidTitle, t.promo.badImage)] });
  }

  const guild = await getGuild(i.guildId);
  if (!guild?.channel_id) return i.editReply({ embeds: [warn(t.notSetUp.title, t.notSetUp.text)] });

  const request = await createPromoRequest({
    guild_id: i.guildId,
    user_id: i.user.id,
    title,
    description,
    url,
    image_url: image,
    theme: guild.theme,
    points,
  });
  if (!request) {
    const total = await balance(i.guildId);
    return i.editReply({ embeds: [warn(t.promo.notEnoughTitle, t.promo.notEnough(count(lang, total, t.points.unit), points))] });
  }

  // Show the ad as other servers will see it.
  const preview = adMessage(
    { ...request, id: 0, author: i.guild.name, button_label: null, active: true, max_posts: points, ...videoFields(url) },
    url,
    lang,
  );
  return i.editReply({
    embeds: [card(`✅ ${t.promo.sentTitle}`, t.promo.sent(points), "success"), ...preview.embeds],
    components: preview.components,
  });
}
