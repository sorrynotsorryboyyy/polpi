import { Client, Events, GatewayIntentBits, MessageFlags, REST, Routes } from "discord.js";
import { ensureSchema } from "./db.ts";
import { adminCommands, handleCommand, publicCommands } from "./commands.ts";
import { startScheduler } from "./ads.ts";
import { markGuildLeft, upsertGuild } from "./store.ts";

for (const name of ["DISCORD_TOKEN", "DATABASE_URL", "SITE_URL"]) {
  if (!process.env[name]) throw new Error(`${name} is not set (see bot/.env.example)`);
}
const TOKEN = process.env.DISCORD_TOKEN!;
const ADMIN_GUILD_ID = process.env.ADMIN_GUILD_ID;

// Only the Guilds intent: no access to members or message content.
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  await ensureSchema();

  const rest = new REST().setToken(TOKEN);
  await rest.put(Routes.applicationCommands(c.application.id), { body: publicCommands.map((cmd) => cmd.toJSON()) });
  if (ADMIN_GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(c.application.id, ADMIN_GUILD_ID), {
      body: adminCommands.map((cmd) => cmd.toJSON()),
    });
  } else {
    console.warn("ADMIN_GUILD_ID is not set: the /campagne commands are not registered.");
  }

  for (const guild of c.guilds.cache.values()) await upsertGuild(guild.id, guild.name, guild.memberCount);
  startScheduler(c);

  const invite = `https://discord.com/oauth2/authorize?client_id=${c.application.id}&scope=bot+applications.commands&permissions=19456`;
  console.log(`Polpi is online as ${c.user.tag} on ${c.guilds.cache.size} server(s).\nInvite link: ${invite}`);
});

client.on(Events.GuildCreate, (guild) => upsertGuild(guild.id, guild.name, guild.memberCount).catch(console.error));
client.on(Events.GuildDelete, (guild) => markGuildLeft(guild.id).catch(console.error));

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  try {
    await handleCommand(interaction);
  } catch (err) {
    console.error(`/${interaction.commandName} failed`, err);
    const content = "Oups, une erreur est survenue. Réessaie dans un instant.";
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
