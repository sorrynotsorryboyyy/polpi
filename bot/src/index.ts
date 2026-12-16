import { ActivityType, Client, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits, REST, Routes, type Guild } from "discord.js";
import { ensureSchema } from "./db.ts";
import { adminCommands, handleCommand, handleModal, helpCard, publicCommands } from "./commands.ts";
import { texts } from "./i18n.ts";
import { startScheduler } from "./ads.ts";
import { handleRequestButton, startRequestWatcher } from "./requests.ts";
import { handleReviewButton, startReviewWatcher } from "./review.ts";
import { startAudienceCredit } from "./points.ts";
import { startListingStats } from "./listings.ts";
import { markGuildLeft, upsertGuild } from "./store.ts";

for (const name of ["DISCORD_TOKEN", "DATABASE_URL", "SITE_URL"]) {
  if (!process.env[name]) throw new Error(`${name} is not set (see bot/.env.example)`);
}
const TOKEN = process.env.DISCORD_TOKEN!;
const ADMIN_GUILD_ID = process.env.ADMIN_GUILD_ID;

// Only the Guilds intent: no access to members or message content.
const client = new Client({
  intents: [GatewayIntentBits.Guilds],
  presence: { activities: [{ type: ActivityType.Custom, name: "🐙 /aide pour commencer" }] },
});

/** Says hello in the server's system channel (if allowed) right after being added. */
async function welcome(guild: Guild) {
  const channel = guild.systemChannel;
  const me = guild.members.me;
  if (!channel || !me || !channel.permissionsFor(me).has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) return;
  await channel.send({ embeds: [helpCard("fr")] });
}

/** The /campagne commands live only on the owner's server; Discord refuses them until the bot is in it. */
async function registerAdminCommands(appId: string) {
  if (!ADMIN_GUILD_ID) {
    console.warn("ADMIN_GUILD_ID is not set: the /campagne commands are not registered.");
    return;
  }
  try {
    await new REST().setToken(TOKEN).put(Routes.applicationGuildCommands(appId, ADMIN_GUILD_ID), {
      body: adminCommands.map((cmd) => cmd.toJSON()),
    });
    console.log("/campagne commands registered on your server.");
  } catch {
    console.warn("/campagne commands will be added as soon as the bot joins your server (ADMIN_GUILD_ID).");
  }
}

client.once(Events.ClientReady, async (c) => {
  const invite = `https://discord.com/oauth2/authorize?client_id=${c.application.id}&scope=bot+applications.commands&permissions=19456`;
  console.log(`Polpi is online as ${c.user.tag} on ${c.guilds.cache.size} server(s).\nInvite link: ${invite}`);

  await ensureSchema();
  await new REST().setToken(TOKEN).put(Routes.applicationCommands(c.application.id), {
    body: publicCommands.map((cmd) => cmd.toJSON()),
  });
  await registerAdminCommands(c.application.id);

  for (const guild of c.guilds.cache.values()) await upsertGuild(guild.id, guild.name, guild.memberCount);
  startScheduler(c);
  startRequestWatcher(c);
  startReviewWatcher(c);
  startAudienceCredit();
  startListingStats(c);
});

client.on(Events.GuildCreate, (guild) => {
  console.log(`Added to server: ${guild.name}`);
  upsertGuild(guild.id, guild.name, guild.memberCount).catch(console.error);
  if (guild.id === ADMIN_GUILD_ID) void registerAdminCommands(guild.client.application.id);
  welcome(guild).catch((err) => console.warn("welcome message failed", err));
});
client.on(Events.GuildDelete, (guild) => markGuildLeft(guild.id).catch(console.error));

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isModalSubmit()) {
    await handleModal(interaction).catch(async (err) => {
      console.error("form failed", err);
      const content = texts.fr.error;
      if (interaction.deferred || interaction.replied) await interaction.editReply({ content, embeds: [] }).catch(() => {});
      else await interaction.reply({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
    });
    return;
  }
  if (interaction.isButton() && /^(req|promo):/.test(interaction.customId)) {
    await handleRequestButton(interaction).catch((err) => console.error("request button failed", err));
    return;
  }
  if (interaction.isButton() && interaction.customId.startsWith("rev:")) {
    await handleReviewButton(interaction).catch((err) => console.error("review button failed", err));
    return;
  }
  if (!interaction.isChatInputCommand()) return;
  try {
    await handleCommand(interaction);
  } catch (err) {
    console.error(`/${interaction.commandName} failed`, err);
    const content = texts.fr.error;
    if (interaction.deferred || interaction.replied) await interaction.editReply(content).catch(() => {});
    else await interaction.reply({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

try {
  await client.login(TOKEN);
} catch (err) {
  if ((err as { code?: string }).code === "TokenInvalid") {
    console.error("DISCORD_TOKEN is invalid: copy it again from the Developer Portal (Bot → Reset Token) into bot/.env.");
  } else {
    console.error("Could not connect to Discord", err);
  }
  process.exit(1);
}
