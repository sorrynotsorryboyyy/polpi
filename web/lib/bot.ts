/** Discord application ID of the Polpi bot (public). */
const CLIENT_ID = process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID ?? "1582253010384461957";

/**
 * Link that adds the bot to a server, with only the permissions it needs:
 * View Channel, Send Messages, Embed Links (19456).
 */
export const BOT_INVITE_URL = `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&scope=bot+applications.commands&permissions=19456`;
