import {
  ChannelType,
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type EmbedBuilder,
  type GuildTextBasedChannel,
} from "discord.js";
import { NEEDED, adMessage, postNextAd } from "./ads.ts";
import { FREQUENCIES, THEMES, frequencyLabel, themeLabel } from "./themes.ts";
import { PUBLIC_URL, card, plural } from "./ui.ts";
import {
  campaignStats,
  configureGuild,
  createCampaign,
  getCampaign,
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

/** Commands for any server admin (Manage Server permission), except /aide which everyone can use. */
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
  new SlashCommandBuilder()
    .setName("aide")
    .setDescription("Comment fonctionne Polpi")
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
        .addStringOption((o) => o.setName("theme").setDescription("Thème ciblé (par défaut : tous)").addChoices(...themeChoices)))
    .addSubcommand((s) =>
      s.setName("apercu").setDescription("Voir une campagne telle qu'elle sera affichée (visible par toi seul)")
        .addIntegerOption((o) => o.setName("id").setDescription("Numéro de la campagne").setRequired(true)))
    .addSubcommand((s) => s.setName("liste").setDescription("Lister les campagnes"))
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
function statsCard(title: string, rows: CampaignStats[], network: boolean) {
  const embed = card(title);
  if (rows.length === 0) return embed.setDescription("Aucune campagne affichée pour l'instant.");
  const totals = rows.reduce((t, r) => ({ posts: t.posts + r.posts, clicks: t.clicks + r.clicks }), { posts: 0, clicks: 0 });
  embed.setDescription(`**${plural(totals.posts, "affichage")}** · **${plural(totals.clicks, "clic")}** au total`);
  for (const r of rows.slice(0, 10)) {
    embed.addFields({
      name: r.title.slice(0, 250),
      value:
        `📣 ${plural(r.posts, "affichage")}` +
        (network ? ` sur ${plural(r.servers, "serveur")}` : "") +
        `\n👆 ${plural(r.clicks, "clic")} · ${plural(r.visitors, "visiteur unique", "visiteurs uniques")}`,
      inline: true,
    });
  }
  return embed;
}

/** Shown on /aide and when the bot joins a server. */
export function helpCard() {
  return card(
    "Salut, moi c'est Polpi 🐙",
    "Je diffuse des campagnes (vidéos, produits, serveurs…) du thème de ton serveur, " +
      "et ton serveur touche une part des gains et des points pour se faire connaître.",
  ).addFields(
    { name: "1. Configure-moi", value: "`/setup` : le salon, la fréquence et le thème de ton serveur." },
    { name: "2. Teste", value: "`/publier` : j'affiche une campagne tout de suite." },
    { name: "3. Suis tes résultats", value: "`/stats` : affichages et clics sur ton serveur. `/pause` pour m'arrêter." },
    { name: "Sans spam", value: "Un seul message à la fréquence que tu choisis, toujours marqué « Sponsorisé ». Je ne récompense jamais les membres." },
  ).setURL(`${PUBLIC_URL}/fr`);
}

// ---- Handlers ----

async function setup(i: ChatInputCommandInteraction<"cached">) {
  const channel = i.options.getChannel("salon", true) as GuildTextBasedChannel;
  const hours = i.options.getInteger("frequence", true);
  const theme = i.options.getString("theme", true);
  const me = i.guild.members.me;
  if (!me || !channel.permissionsFor(me).has([...NEEDED])) {
    return oops(i, "Il me manque des droits", `Dans ${channel}, il me faut **Voir le salon**, **Envoyer des messages** et **Intégrer des liens**.`);
  }
  await upsertGuild(i.guildId, i.guild.name, i.guild.memberCount);
  await configureGuild(i.guildId, channel.id, hours, theme);
  return send(i, card("✅ C'est réglé !", undefined, "success").addFields(
    { name: "Salon", value: `${channel}`, inline: true },
    { name: "Fréquence", value: frequencyLabel(hours), inline: true },
    { name: "Thème", value: themeLabel(theme), inline: true },
    { name: "Et maintenant ?", value: "`/publier` pour afficher une campagne tout de suite, `/pause` pour arrêter." },
  ));
}

async function publish(i: ChatInputCommandInteraction<"cached">) {
  const guild = await getGuild(i.guildId);
  if (!guild?.channel_id) return oops(i, "Pas encore configuré", "Lance d'abord `/setup`.");
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const result = await postNextAd(i.client, guild);
  const errors = {
    "no-campaign": "Aucune campagne disponible pour ton thème en ce moment.",
    "no-channel": "Le salon configuré n'existe plus : relance `/setup`.",
    "no-permission": "Je n'ai plus les droits pour publier dans le salon configuré (Voir le salon, Envoyer des messages, Intégrer des liens).",
  };
  return i.editReply({
    embeds: [result.ok
      ? card("✅ Campagne publiée", `**${result.campaign.title}** dans <#${guild.channel_id}>.`, "success")
      : card("⚠️ Rien n'a été publié", errors[result.reason], "warning")],
  });
}

async function pause(i: ChatInputCommandInteraction<"cached">) {
  const resume = i.options.getBoolean("reprendre") ?? false;
  const done = await setGuildActive(i.guildId, resume);
  if (!done) return oops(i, "Pas encore configuré", "Lance d'abord `/setup`.");
  return resume
    ? ok(i, "C'est reparti", "Les campagnes vont reprendre à la fréquence choisie.")
    : send(i, card("⏸️ Polpi est en pause", "Reprends avec `/pause reprendre:Vrai`."));
}

async function campaign(i: ChatInputCommandInteraction<"cached">) {
  if (!OWNER_ID || i.user.id !== OWNER_ID) return oops(i, "Commande réservée", "Cette commande est réservée à l'équipe Polpi.");
  const sub = i.options.getSubcommand();

  if (sub === "creer") {
    const url = i.options.getString("lien", true).trim();
    const image = i.options.getString("image")?.trim() || null;
    if (!URL_RE.test(url)) return oops(i, "Lien invalide", "Le lien doit commencer par `https://` (ou `http://`).");
    if (image && !URL_RE.test(image)) return oops(i, "Image invalide", "Le lien de l'image doit commencer par `https://`.");
    const created = await createCampaign({
      title: i.options.getString("titre", true).trim(),
      description: i.options.getString("description", true).trim().replace(/\\n/g, "\n"),
      url,
      image_url: image,
      author: i.options.getString("auteur")?.trim() || null,
      button_label: i.options.getString("bouton")?.trim() || null,
      theme: i.options.getString("theme"),
    });
    // Show the result right away, as members will see it (with the real link instead of a tracking one).
    const preview = adMessage(created, created.url, true);
    return i.reply({
      content: `✅ Campagne **#${created.id}** créée (${themeLabel(created.theme)}). Voici l'aperçu, teste-la avec \`/publier\` :`,
      ...preview,
      flags: MessageFlags.Ephemeral,
    });
  }

  if (sub === "apercu") {
    const id = i.options.getInteger("id", true);
    const found = await getCampaign(id);
    if (!found) return oops(i, `Pas de campagne #${id}`);
    return i.reply({ content: `Aperçu de la campagne **#${id}** :`, ...adMessage(found, found.url, true), flags: MessageFlags.Ephemeral });
  }

  if (sub === "liste") {
    const rows = await listCampaigns();
    if (rows.length === 0) return send(i, card("Aucune campagne", "Crée la première avec `/campagne creer`."));
    return send(i, card("📋 Campagnes").setDescription(rows
      .map((c) => `${c.active ? "🟢" : "⚪"} **#${c.id} ${c.title}** · ${themeLabel(c.theme)}\n└ ${plural(c.posts, "affichage")}, ${plural(c.clicks, "clic")}`)
      .join("\n")
      .slice(0, 4000)));
  }

  if (sub === "stop" || sub === "activer") {
    const id = i.options.getInteger("id", true);
    const done = await setCampaignActive(id, sub === "activer");
    if (!done) return oops(i, `Pas de campagne #${id}`);
    return sub === "stop" ? send(i, card(`⏹️ Campagne #${id} arrêtée`)) : ok(i, `Campagne #${id} réactivée`);
  }

  if (sub === "stats") {
    const rows = await campaignStats({ campaignId: i.options.getInteger("id") });
    return send(i, statsCard("📊 Résultats sur le réseau", rows, true));
  }
}

/** Routes a slash command to its handler. */
export async function handleCommand(i: ChatInputCommandInteraction) {
  if (!i.inCachedGuild()) return i.reply({ content: "Utilise Polpi depuis un serveur.", flags: MessageFlags.Ephemeral });
  switch (i.commandName) {
    case "setup": return setup(i);
    case "publier": return publish(i);
    case "stats": return send(i, statsCard(`📊 Résultats sur ${i.guild.name}`, await campaignStats({ guildId: i.guildId }), false));
    case "pause": return pause(i);
    case "aide": return send(i, helpCard());
    case "campagne": return campaign(i);
  }
}
