import {
  ChannelType,
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type ModalSubmitInteraction,
  type EmbedBuilder,
  type GuildTextBasedChannel,
} from "discord.js";
import { NEEDED, adMessage, postNextAd } from "./ads.ts";
import { FREQUENCIES, THEMES, frequencyLabel, themeLabel } from "./themes.ts";
import { LANGS, asLang, count, texts, type Lang } from "./i18n.ts";
import { PUBLIC_URL, card, reportUrl } from "./ui.ts";
import { promoMessage, requestMessage } from "./requests.ts";
import { pointsCommand, promoteCommand, promoteSubmit } from "./promo.ts";
import { MIN_PROMO_POINTS, grantWelcome, pendingPromos } from "./points.ts";
import { isImageUrl } from "./image.ts";
import { WATCH_CHOICES } from "./video.ts";
import { campaignsFor, decideFromCommand, sendNewReviews, setReviewChannel } from "./review.ts";
import {
  campaignStats,
  configureGuild,
  createCampaign,
  getCampaign,
  getGuild,
  listCampaigns,
  pendingRequests,
  setCampaignActive,
  setGuildActive,
  setGuildLang,
  upsertGuild,
  type CampaignStats,
} from "./store.ts";

const OWNER_ID = process.env.OWNER_ID ?? "";
const URL_RE = /^https?:\/\/\S+\.\S+$/i;

// Discord shows these English descriptions to members whose Discord is in English.
const en = (text: string) => ({ "en-US": text, "en-GB": text });
const themeChoices = THEMES.map((t) => ({ name: t.fr, value: t.value, name_localizations: en(t.en) }));

// ---- Definitions ----

/** Commands for any server admin (Manage Server permission), except /aide which everyone can use. */
export const publicCommands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Choisir où et à quelle fréquence Polpi affiche les campagnes")
    .setDescriptionLocalizations(en("Choose where and how often Polpi shows campaigns"))
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) =>
      o.setName("salon").setDescription("Salon où publier les campagnes").setDescriptionLocalizations(en("Channel where campaigns are posted"))
        .setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addIntegerOption((o) =>
      o.setName("frequence").setDescription("À quelle fréquence publier").setDescriptionLocalizations(en("How often to post"))
        .setRequired(true)
        .addChoices(...FREQUENCIES.map((f) => ({ name: f.fr, value: f.hours, name_localizations: en(f.en) }))))
    .addStringOption((o) =>
      o.setName("theme").setDescription("Le thème de ton serveur").setDescriptionLocalizations(en("Your server's niche"))
        .setRequired(true).addChoices(...themeChoices)),
  new SlashCommandBuilder()
    .setName("publier")
    .setDescription("Publier une campagne maintenant dans le salon configuré")
    .setDescriptionLocalizations(en("Post a campaign now in the configured channel"))
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName("stats")
    .setDescription("Affichages et clics des campagnes sur ce serveur")
    .setDescriptionLocalizations(en("Campaign impressions and clicks on this server"))
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName("pause")
    .setDescription("Mettre en pause ou reprendre l'affichage des campagnes")
    .setDescriptionLocalizations(en("Pause or resume campaigns"))
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addBooleanOption((o) =>
      o.setName("reprendre").setDescription("Vrai pour reprendre après une pause").setDescriptionLocalizations(en("True to resume after a pause"))),
  new SlashCommandBuilder()
    .setName("langue")
    .setDescription("Choisir la langue de Polpi sur ce serveur")
    .setDescriptionLocalizations(en("Choose Polpi's language on this server"))
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) =>
      o.setName("langue").setDescription("Langue des annonces et des messages").setDescriptionLocalizations(en("Language of ads and messages"))
        .setRequired(true).addChoices(...LANGS.map((l) => ({ name: l.label, value: l.value })))),
  new SlashCommandBuilder()
    .setName("points")
    .setDescription("Le solde de points Polpi de ton serveur")
    .setDescriptionLocalizations(en("Your server's Polpi points balance"))
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName("promouvoir")
    .setDescription("Dépenser tes points pour faire connaître ton serveur sur d'autres serveurs de ton thème")
    .setDescriptionLocalizations(en("Spend your points to promote your server on other servers in your niche"))
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addIntegerOption((o) =>
      o.setName("points").setDescription("Points à dépenser : 1 point = 1 affichage").setDescriptionLocalizations(en("Points to spend: 1 point = 1 post"))
        .setRequired(true).setMinValue(MIN_PROMO_POINTS).setMaxValue(1000)),
  new SlashCommandBuilder()
    .setName("controle")
    .setDescription("Choisir quelles campagnes sont affichées sur ton serveur")
    .setDescriptionLocalizations(en("Choose which campaigns are shown on your server"))
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) =>
      s.setName("validation").setDescription("Valider chaque campagne avant qu'elle soit affichée").setDescriptionLocalizations(en("Approve each campaign before it is shown"))
        .addChannelOption((o) =>
          o.setName("salon").setDescription("Salon privé où recevoir les campagnes à valider").setDescriptionLocalizations(en("Private channel where campaigns to approve are sent"))
            .setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) =>
      s.setName("automatique").setDescription("Afficher les campagnes sans validation (sauf celles refusées)").setDescriptionLocalizations(en("Show campaigns without review (except refused ones)")))
    .addSubcommand((s) =>
      s.setName("campagnes").setDescription("Voir les campagnes disponibles et tes choix").setDescriptionLocalizations(en("See available campaigns and your choices")))
    .addSubcommand((s) =>
      s.setName("accepter").setDescription("Accepter une campagne").setDescriptionLocalizations(en("Accept a campaign"))
        .addIntegerOption((o) => o.setName("numero").setDescription("Numéro de la campagne").setDescriptionLocalizations(en("Campaign number")).setRequired(true).setMinValue(1)))
    .addSubcommand((s) =>
      s.setName("refuser").setDescription("Refuser une campagne : elle ne sera plus affichée ici").setDescriptionLocalizations(en("Refuse a campaign: it will no longer be shown here"))
        .addIntegerOption((o) => o.setName("numero").setDescription("Numéro de la campagne").setDescriptionLocalizations(en("Campaign number")).setRequired(true).setMinValue(1))),
  new SlashCommandBuilder()
    .setName("aide")
    .setDescription("Comment fonctionne Polpi")
    .setDescriptionLocalizations(en("How Polpi works"))
    .setContexts(InteractionContextType.Guild),
];

/** Campaign management, registered only on the owner's server and checked against OWNER_ID. */
export const adminCommands = [
  new SlashCommandBuilder()
    .setName("campagne")
    .setDescription("Gérer les campagnes Polpi (propriétaire uniquement)")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) =>
      s.setName("creer").setDescription("Créer une campagne")
        .addStringOption((o) => o.setName("titre").setDescription("Titre de l'annonce").setRequired(true).setMaxLength(200))
        .addStringOption((o) => o.setName("description").setDescription("Texte de l'annonce (\\n pour aller à la ligne)").setRequired(true).setMaxLength(1000))
        .addStringOption((o) => o.setName("lien").setDescription("Lien de destination (https://…)").setRequired(true).setMaxLength(500))
        .addStringOption((o) => o.setName("image").setDescription("Lien d'une image (https://…)").setMaxLength(500))
        .addStringOption((o) => o.setName("auteur").setDescription("Nom de l'annonceur affiché en haut").setMaxLength(100))
        .addStringOption((o) => o.setName("bouton").setDescription("Texte du bouton (par défaut : Découvrir)").setMaxLength(60))
        .addStringOption((o) => o.setName("theme").setDescription("Thème ciblé (par défaut : tous)").addChoices(...themeChoices))
        .addIntegerOption((o) => o.setName("duree").setDescription("Vidéo YouTube ou Twitch : secondes à regarder pour une vue qualifiée (par défaut : 30)")
          .addChoices(...WATCH_CHOICES.map((s) => ({ name: `${s} secondes`, value: s })))))
    .addSubcommand((s) =>
      s.setName("apercu").setDescription("Voir une campagne telle qu'elle sera affichée (visible par toi seul)")
        .addIntegerOption((o) => o.setName("id").setDescription("Numéro de la campagne").setRequired(true)))
    .addSubcommand((s) => s.setName("liste").setDescription("Lister les campagnes"))
    .addSubcommand((s) => s.setName("demandes").setDescription("Revoir les campagnes (gratuites et /promouvoir) en attente de validation"))
    .addSubcommand((s) =>
      s.setName("stop").setDescription("Arrêter une campagne")
        .addIntegerOption((o) => o.setName("id").setDescription("Numéro de la campagne").setRequired(true)))
    .addSubcommand((s) =>
      s.setName("activer").setDescription("Réactiver une campagne")
        .addIntegerOption((o) => o.setName("id").setDescription("Numéro de la campagne").setRequired(true)))
    .addSubcommand((s) =>
      s.setName("stats").setDescription("Résultats des campagnes sur tout le réseau")
        .addIntegerOption((o) => o.setName("id").setDescription("Numéro de la campagne (vide : toutes)"))),
];

// ---- Replies ----

const send = (i: ChatInputCommandInteraction, embed: EmbedBuilder) =>
  i.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });

const ok = (i: ChatInputCommandInteraction, title: string, text?: string) => send(i, card(`✅ ${title}`, text, "success"));
const oops = (i: ChatInputCommandInteraction, title: string, text?: string) => send(i, card(`⚠️ ${title}`, text, "warning"));

/** Results card: one field per campaign. */
function statsCard(lang: Lang, title: string, rows: CampaignStats[], network: boolean) {
  const t = texts[lang].stats;
  const embed = card(title);
  if (rows.length === 0) return embed.setDescription(t.none);
  const totals = rows.reduce((s, r) => ({ posts: s.posts + r.posts, clicks: s.clicks + r.clicks }), { posts: 0, clicks: 0 });
  embed.setDescription(t.total(count(lang, totals.posts, t.display), count(lang, totals.clicks, t.click)));
  for (const r of rows.slice(0, 10)) {
    embed.addFields({
      name: r.title.slice(0, 250),
      value:
        `📣 ${count(lang, r.posts, t.display)}` +
        (network ? ` ${t.on} ${count(lang, r.servers, t.server)}` : "") +
        `\n👆 ${count(lang, r.clicks, t.click)} · ${count(lang, r.visitors, t.visitor)}` +
        (r.min_watch_seconds ? `\n▶️ ${count(lang, r.qualified, t.qualified)} ${t.watch(r.min_watch_seconds, r.avg_watch)}` : "") +
        (network && r.flagged ? `\n🚩 ${t.flagged(r.flagged)}` : ""),
      inline: true,
    });
  }
  return embed;
}

/** Shown on /aide and when the bot joins a server. */
export function helpCard(lang: Lang) {
  const t = texts[lang].help;
  return card(t.title, t.intro)
    .addFields(t.fields.map(([name, value]) => ({ name, value })))
    .setURL(`${PUBLIC_URL}/${lang}`);
}

/** The language chosen for this server (French until /langue says otherwise). */
async function langOf(guildId: string) {
  return asLang((await getGuild(guildId))?.lang);
}

// ---- Handlers ----

async function setup(i: ChatInputCommandInteraction<"cached">, lang: Lang) {
  const t = texts[lang];
  const channel = i.options.getChannel("salon", true) as GuildTextBasedChannel;
  const hours = i.options.getInteger("frequence", true);
  const theme = i.options.getString("theme", true);
  const me = i.guild.members.me;
  if (!me || !channel.permissionsFor(me).has([...NEEDED])) {
    return oops(i, t.missingRights.title, t.missingRights.text(`${channel}`));
  }
  await upsertGuild(i.guildId, i.guild.name, i.guild.memberCount);
  await configureGuild(i.guildId, channel.id, hours, theme);
  const bonus = await grantWelcome(i.guildId);
  const embed = card(`✅ ${t.setupDone.title}`, undefined, "success").addFields(
    { name: t.setupDone.channel, value: `${channel}`, inline: true },
    { name: t.setupDone.frequency, value: frequencyLabel(hours, lang), inline: true },
    { name: t.setupDone.theme, value: themeLabel(theme, lang), inline: true },
    { name: t.setupDone.next, value: t.setupDone.nextText },
  );
  if (bonus) embed.addFields({ name: t.setupDone.bonus, value: t.setupDone.bonusText(bonus) });
  return send(i, embed);
}

async function publish(i: ChatInputCommandInteraction<"cached">, lang: Lang) {
  const t = texts[lang];
  const guild = await getGuild(i.guildId);
  if (!guild?.channel_id) return oops(i, t.notSetUp.title, t.notSetUp.text);
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const result = await postNextAd(i.client, guild);
  return i.editReply({
    embeds: [result.ok
      ? card(`✅ ${t.published.title}`, t.published.text(result.campaign.title, `<#${guild.channel_id}>`), "success")
      : card(`⚠️ ${t.notPublished.title}`, t.notPublished[result.reason], "warning")],
  });
}

async function pause(i: ChatInputCommandInteraction<"cached">, lang: Lang) {
  const t = texts[lang];
  const resume = i.options.getBoolean("reprendre") ?? false;
  const done = await setGuildActive(i.guildId, resume);
  if (!done) return oops(i, t.notSetUp.title, t.notSetUp.text);
  return resume ? ok(i, t.resumed.title, t.resumed.text) : send(i, card(`⏸️ ${t.paused.title}`, t.paused.text));
}

async function language(i: ChatInputCommandInteraction<"cached">) {
  const lang = asLang(i.options.getString("langue", true));
  await upsertGuild(i.guildId, i.guild.name, i.guild.memberCount);
  await setGuildLang(i.guildId, lang);
  return ok(i, texts[lang].language.title, texts[lang].language.text);
}

async function control(i: ChatInputCommandInteraction<"cached">, lang: Lang) {
  const t = texts[lang];
  const guild = await getGuild(i.guildId);
  if (!guild?.channel_id) return oops(i, t.notSetUp.title, t.notSetUp.text);
  const sub = i.options.getSubcommand();

  if (sub === "validation") {
    const channel = i.options.getChannel("salon", true) as GuildTextBasedChannel;
    const me = i.guild.members.me;
    if (!me || !channel.permissionsFor(me).has([...NEEDED])) return oops(i, t.missingRights.title, t.missingRights.text(`${channel}`));
    await setReviewChannel(i.guildId, channel.id);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const sent = await sendNewReviews(i.client, { ...guild, review_channel_id: channel.id });
    const embed = card(`🛡️ ${t.control.reviewOn}`, t.control.reviewOnText(`${channel}`, sent), "success");
    if (channel.permissionsFor(i.guild.roles.everyone).has(PermissionFlagsBits.ViewChannel)) embed.setFooter({ text: t.control.reviewTip });
    return i.editReply({ embeds: [embed] });
  }

  if (sub === "automatique") {
    await setReviewChannel(i.guildId, null);
    return send(i, card(`⚡ ${t.control.reviewOff}`, t.control.reviewOffText, "success"));
  }

  if (sub === "campagnes") {
    const rows = await campaignsFor(guild);
    const review = guild.review_channel_id !== null;
    const lines = rows.map((c) => {
      const status = c.status ?? (review ? "pending" : "none");
      return `**n°${c.id}** · ${c.title.slice(0, 80)} · ${t.control.status[status]}`;
    });
    return send(i, card(`🛡️ ${t.control.listTitle}`,
      [t.control.listMode(review), "", ...(lines.length ? lines : [t.control.listNone]), "", t.control.listHelp].join("\n").slice(0, 4000)));
  }

  const id = i.options.getInteger("numero", true);
  const status = sub === "accepter" ? "approved" : "rejected";
  if (!(await decideFromCommand(i.client, guild, id, status, i.user.id))) return oops(i, t.control.unknown(id));
  return ok(i, t.control.done(id, status), t.control.doneText(status));
}

async function campaign(i: ChatInputCommandInteraction<"cached">) {
  if (!OWNER_ID || i.user.id !== OWNER_ID) return oops(i, "Commande réservée", "Cette commande est réservée à l'équipe Polpi.");
  const sub = i.options.getSubcommand();

  if (sub === "creer") {
    const url = i.options.getString("lien", true).trim();
    const image = i.options.getString("image")?.trim() || null;
    if (!URL_RE.test(url)) return oops(i, "Lien invalide", "Le lien doit commencer par `https://` (ou `http://`).");
    if (image && !URL_RE.test(image)) return oops(i, "Image invalide", "Le lien de l'image doit commencer par `https://`.");
    if (image && !(await isImageUrl(image))) {
      return oops(i, "Ce lien n'est pas une image", "Il mène à une page web, pas au fichier de l'image. Fais un clic droit sur l'image → **Copier l'adresse de l'image**, puis recommence.");
    }
    const created = await createCampaign({
      title: i.options.getString("titre", true).trim(),
      description: i.options.getString("description", true).trim().replace(/\\n/g, "\n"),
      url,
      image_url: image,
      author: i.options.getString("auteur")?.trim() || null,
      button_label: i.options.getString("bouton")?.trim() || null,
      theme: i.options.getString("theme"),
      min_watch_seconds: i.options.getInteger("duree"),
    });
    // Show the result right away, as members will see it (with the real link instead of a tracking one).
    return i.reply({
      content:
        `✅ Campagne **#${created.id}** créée (${themeLabel(created.theme)}).` +
        (created.video_id ? ` 🎬 Vidéo ${created.platform === "twitch" ? "Twitch" : "YouTube"} : une vue est qualifiée après **${created.min_watch_seconds} s** regardées sur Polpi.` : "") +
        ` Voici l'aperçu, teste-la avec \`/publier\`.\n📊 Résultats pour l'annonceur : ${reportUrl(created.report_token)}`,
      ...adMessage(created, created.url, "fr"),
      flags: MessageFlags.Ephemeral,
    });
  }

  if (sub === "apercu") {
    const id = i.options.getInteger("id", true);
    const found = await getCampaign(id);
    if (!found) return oops(i, `Pas de campagne #${id}`);
    return i.reply({
      content: `Aperçu de la campagne **#${id}** · 📊 résultats : ${reportUrl(found.report_token)}`,
      ...adMessage(found, found.url, "fr"),
      flags: MessageFlags.Ephemeral,
    });
  }

  if (sub === "liste") {
    const rows = await listCampaigns();
    if (rows.length === 0) return send(i, card("Aucune campagne", "Crée la première avec `/campagne creer`."));
    const t = texts.fr.stats;
    return send(i, card("📋 Campagnes").setDescription(rows
      .map((c) => `${c.active ? "🟢" : "⚪"} **#${c.id} ${c.title}** · ${themeLabel(c.theme)}\n└ ${count("fr", c.posts, t.display)}${c.max_posts ? ` / ${c.max_posts}` : ""}, ${count("fr", c.clicks, t.click)} · [résultats](<${reportUrl(c.report_token)}>)`)
      .join("\n")
      .slice(0, 4000)));
  }

  if (sub === "demandes") {
    const [rows, promos] = await Promise.all([pendingRequests(), pendingPromos()]);
    const total = rows.length + promos.length;
    if (total === 0) return send(i, card("Aucune demande en attente", "Les nouvelles demandes t'arrivent aussi en message privé."));
    await i.reply({ content: `📬 **${total}** demande(s) en attente :`, flags: MessageFlags.Ephemeral });
    const messages = [...rows.map(requestMessage), ...promos.map(promoMessage)];
    for (const m of messages.slice(0, 8)) await i.followUp({ ...m, flags: MessageFlags.Ephemeral });
    return;
  }

  if (sub === "stop" || sub === "activer") {
    const id = i.options.getInteger("id", true);
    const done = await setCampaignActive(id, sub === "activer");
    if (!done) return oops(i, `Pas de campagne #${id}`);
    return sub === "stop" ? send(i, card(`⏹️ Campagne #${id} arrêtée`)) : ok(i, `Campagne #${id} réactivée`);
  }

  if (sub === "stats") {
    const rows = await campaignStats({ campaignId: i.options.getInteger("id") });
    return send(i, statsCard("fr", `📊 ${texts.fr.stats.networkTitle}`, rows, true));
  }
}

/** Routes a slash command to its handler. */
export async function handleCommand(i: ChatInputCommandInteraction) {
  if (!i.inCachedGuild()) return i.reply({ content: texts.fr.guildOnly, flags: MessageFlags.Ephemeral });
  if (i.commandName === "campagne") return campaign(i);
  if (i.commandName === "langue") return language(i);

  const lang = await langOf(i.guildId);
  switch (i.commandName) {
    case "setup": return setup(i, lang);
    case "publier": return publish(i, lang);
    case "stats": return send(i, statsCard(lang, `📊 ${texts[lang].stats.title(i.guild.name)}`, await campaignStats({ guildId: i.guildId }), false));
    case "pause": return pause(i, lang);
    case "points": return pointsCommand(i, lang);
    case "promouvoir": return promoteCommand(i, lang);
    case "controle": return control(i, lang);
    case "aide": return send(i, helpCard(lang));
  }
}

/** Routes a submitted form (modal) to its handler. */
export async function handleModal(i: ModalSubmitInteraction) {
  if (!i.inCachedGuild()) return;
  if (i.customId.startsWith("promo:")) return promoteSubmit(i, await langOf(i.guildId));
}
