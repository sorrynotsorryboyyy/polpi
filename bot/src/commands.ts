import {
  ChannelType,
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildTextBasedChannel,
} from "discord.js";
import { NEEDED, postNextAd } from "./ads.ts";
import { FREQUENCIES, THEMES, frequencyLabel, themeLabel } from "./themes.ts";
import {
  campaignStats,
  configureGuild,
  createCampaign,
  getGuild,
  listCampaigns,
  setCampaignActive,
  setGuildActive,
  upsertGuild,
  type CampaignStats,
} from "./store.ts";

const OWNER_ID = process.env.OWNER_ID ?? "";
const URL_RE = /^https?:\/\/\S+\.\S+$/i;
const themeChoices = THEMES.map((t) => ({ name: t.label, value: t.value }));

// ---- Definitions ----

/** Commands for any server admin (Manage Server permission). */
export const publicCommands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Choisir où et à quelle fréquence Polpi affiche les campagnes")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) =>
      o.setName("salon").setDescription("Salon où publier les campagnes").setRequired(true)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addIntegerOption((o) =>
      o.setName("frequence").setDescription("À quelle fréquence publier").setRequired(true)
        .addChoices(...FREQUENCIES.map((f) => ({ name: f.label, value: f.hours }))))
    .addStringOption((o) =>
      o.setName("theme").setDescription("Le thème de ton serveur").setRequired(true).addChoices(...themeChoices)),
  new SlashCommandBuilder()
    .setName("publier")
    .setDescription("Publier une campagne maintenant dans le salon configuré")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName("stats")
    .setDescription("Affichages et clics des campagnes sur ce serveur")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName("pause")
    .setDescription("Mettre en pause ou reprendre l'affichage des campagnes")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addBooleanOption((o) => o.setName("reprendre").setDescription("Vrai pour reprendre après une pause")),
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
        .addStringOption((o) => o.setName("description").setDescription("Texte de l'annonce").setRequired(true).setMaxLength(1000))
        .addStringOption((o) => o.setName("lien").setDescription("Lien de destination (https://…)").setRequired(true).setMaxLength(500))
        .addStringOption((o) => o.setName("image").setDescription("Lien d'une image (https://…)").setMaxLength(500))
        .addStringOption((o) => o.setName("auteur").setDescription("Nom de l'annonceur affiché en haut").setMaxLength(100))
        .addStringOption((o) => o.setName("bouton").setDescription("Texte du bouton (par défaut : Découvrir)").setMaxLength(60))
        .addStringOption((o) => o.setName("theme").setDescription("Thème ciblé (par défaut : tous)").addChoices(...themeChoices)))
    .addSubcommand((s) => s.setName("liste").setDescription("Lister les campagnes"))
    .addSubcommand((s) =>
      s.setName("stop").setDescription("Arrêter une campagne")
        .addIntegerOption((o) => o.setName("id").setDescription("Numéro de la campagne").setRequired(true)))
    .addSubcommand((s) =>
      s.setName("activer").setDescription("Réactiver une campagne")
        .addIntegerOption((o) => o.setName("id").setDescription("Numéro de la campagne").setRequired(true)))
    .addSubcommand((s) =>
      s.setName("stats").setDescription("Résultats d'une campagne sur tout le réseau")
        .addIntegerOption((o) => o.setName("id").setDescription("Numéro de la campagne (vide : toutes)"))),
];

// ---- Handlers ----

const reply = (i: ChatInputCommandInteraction, content: string) =>
  i.reply({ content, flags: MessageFlags.Ephemeral });

function statsLines(rows: CampaignStats[], withServers: boolean) {
  if (rows.length === 0) return "Aucune campagne affichée pour l'instant.";
  return rows
    .map((r) =>
      `**${r.title}** : ${r.posts} affichage${r.posts > 1 ? "s" : ""}` +
      (withServers ? ` sur ${r.servers} serveur${r.servers > 1 ? "s" : ""}` : "") +
      `, ${r.clicks} clic${r.clicks > 1 ? "s" : ""} (${r.visitors} visiteur${r.visitors > 1 ? "s" : ""} unique${r.visitors > 1 ? "s" : ""})`)
    .join("\n");
}

async function setup(i: ChatInputCommandInteraction<"cached">) {
  const channel = i.options.getChannel("salon", true) as GuildTextBasedChannel;
  const hours = i.options.getInteger("frequence", true);
  const theme = i.options.getString("theme", true);
  const me = i.guild.members.me;
  if (!me || !channel.permissionsFor(me).has([...NEEDED])) {
    return reply(i, `Je n'ai pas les droits nécessaires dans ${channel} : il me faut **Voir le salon**, **Envoyer des messages** et **Intégrer des liens**.`);
  }
  await upsertGuild(i.guildId, i.guild.name, i.guild.memberCount);
  await configureGuild(i.guildId, channel.id, hours, theme);
  return reply(i,
    `C'est réglé ! Les campagnes du thème **${themeLabel(theme)}** seront publiées dans ${channel}, ${frequencyLabel(hours).toLowerCase()}.\n` +
    `Utilise \`/publier\` pour en afficher une tout de suite, et \`/pause\` pour arrêter.`);
}

async function publish(i: ChatInputCommandInteraction<"cached">) {
  const guild = await getGuild(i.guildId);
  if (!guild?.channel_id) return reply(i, "Configure d'abord Polpi avec `/setup`.");
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const result = await postNextAd(i.client, guild);
  const messages = {
    "no-campaign": "Aucune campagne disponible pour ton thème en ce moment.",
    "no-channel": "Le salon configuré n'existe plus : relance `/setup`.",
    "no-permission": "Je n'ai plus les droits pour publier dans le salon configuré (Voir le salon, Envoyer des messages, Intégrer des liens).",
  };
  return i.editReply(result.ok ? `Campagne publiée : **${result.campaign.title}** (<#${guild.channel_id}>).` : messages[result.reason]);
}

async function pause(i: ChatInputCommandInteraction<"cached">) {
  const resume = i.options.getBoolean("reprendre") ?? false;
  const done = await setGuildActive(i.guildId, resume);
  if (!done) return reply(i, "Configure d'abord Polpi avec `/setup`.");
  return reply(i, resume ? "C'est reparti : les campagnes vont reprendre." : "Polpi est en pause. Reprends avec `/pause reprendre:Vrai`.");
}

async function campaign(i: ChatInputCommandInteraction<"cached">) {
  if (!OWNER_ID || i.user.id !== OWNER_ID) return reply(i, "Cette commande est réservée à l'équipe Polpi.");
  const sub = i.options.getSubcommand();

  if (sub === "creer") {
    const url = i.options.getString("lien", true).trim();
    const image = i.options.getString("image")?.trim() || null;
    if (!URL_RE.test(url)) return reply(i, "Le lien doit commencer par `https://` (ou `http://`).");
    if (image && !URL_RE.test(image)) return reply(i, "Le lien de l'image doit commencer par `https://`.");
    const created = await createCampaign({
      title: i.options.getString("titre", true).trim(),
      description: i.options.getString("description", true).trim().replace(/\\n/g, "\n"),
      url,
      image_url: image,
      author: i.options.getString("auteur")?.trim() || null,
      button_label: i.options.getString("bouton")?.trim() || null,
      theme: i.options.getString("theme"),
    });
    return reply(i, `Campagne **#${created.id} ${created.title}** créée (${themeLabel(created.theme)}). Teste-la avec \`/publier\` sur un serveur configuré.`);
  }

  if (sub === "liste") {
    const rows = await listCampaigns();
    if (rows.length === 0) return reply(i, "Aucune campagne. Crée la première avec `/campagne creer`.");
    return reply(i, rows
      .map((c) => `${c.active ? "🟢" : "⚪"} **#${c.id} ${c.title}** · ${themeLabel(c.theme)} · ${c.posts} affichage(s), ${c.clicks} clic(s)`)
      .join("\n"));
  }

  if (sub === "stop" || sub === "activer") {
    const id = i.options.getInteger("id", true);
    const done = await setCampaignActive(id, sub === "activer");
    if (!done) return reply(i, `Pas de campagne #${id}.`);
    return reply(i, sub === "stop" ? `Campagne #${id} arrêtée.` : `Campagne #${id} réactivée.`);
  }

  if (sub === "stats") {
    const rows = await campaignStats({ campaignId: i.options.getInteger("id") });
    return reply(i, statsLines(rows, true));
  }
}

/** Routes a slash command to its handler. */
export async function handleCommand(i: ChatInputCommandInteraction) {
  if (!i.inCachedGuild()) return reply(i, "Utilise Polpi depuis un serveur.");
  switch (i.commandName) {
    case "setup": return setup(i);
    case "publier": return publish(i);
    case "stats": return reply(i, statsLines(await campaignStats({ guildId: i.guildId }), false));
    case "pause": return pause(i);
    case "campagne": return campaign(i);
  }
}
