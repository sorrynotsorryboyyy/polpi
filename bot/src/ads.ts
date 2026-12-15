import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  type Client,
  type GuildTextBasedChannel,
} from "discord.js";
import { dueGuilds, nextCampaignFor, recordPost, touchGuild, trackingCode, type Campaign, type Guild } from "./store.ts";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const VIOLET = 0x8b5cf6;

/** Permissions the bot needs in the ad channel. */
export const NEEDED = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.EmbedLinks,
] as const;

const t = (fr: boolean) =>
  fr
    ? { sponsored: "Sponsorisé · diffusé par Polpi", button: "Découvrir" }
    : { sponsored: "Sponsored · delivered by Polpi", button: "Learn more" };

/** The sponsored message: an embed clearly marked as an ad, and a link button to the tracking URL. */
function adMessage(campaign: Campaign, link: string, french: boolean) {
  const text = t(french);
  const embed = new EmbedBuilder()
    .setColor(VIOLET)
    .setTitle(campaign.title)
    .setURL(link)
    .setDescription(campaign.description)
    .setFooter({ text: text.sponsored });
  if (campaign.author) embed.setAuthor({ name: campaign.author });
  if (campaign.image_url) embed.setImage(campaign.image_url);

  const button = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel(campaign.button_label || text.button)
    .setURL(link);
  return { embeds: [embed], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)] };
}

export type PostResult =
  | { ok: true; campaign: Campaign; url: string }
  | { ok: false; reason: "no-campaign" | "no-channel" | "no-permission" };

/** Posts the next campaign in a server's ad channel and records it. */
export async function postNextAd(client: Client, guild: Guild): Promise<PostResult> {
  const campaign = await nextCampaignFor(guild);
  if (!campaign) return { ok: false, reason: "no-campaign" };

  const channel = guild.channel_id ? await client.channels.fetch(guild.channel_id).catch(() => null) : null;
  if (!channel || !(channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement)) {
    return { ok: false, reason: "no-channel" };
  }
  const textChannel = channel as GuildTextBasedChannel;
  const me = textChannel.guild.members.me;
  if (!me || !textChannel.permissionsFor(me).has([...NEEDED])) return { ok: false, reason: "no-permission" };

  const code = await trackingCode(campaign.id, guild.guild_id);
  const url = `${SITE_URL}/c/${code}`;
  const french = textChannel.guild.preferredLocale.startsWith("fr");
  const message = await textChannel.send(adMessage(campaign, url, french));

  await recordPost(campaign.id, guild.guild_id, textChannel.id, message.id, textChannel.guild.memberCount ?? null);
  await touchGuild(guild.guild_id);
  return { ok: true, campaign, url };
}

/** Every minute: post in every server whose frequency has elapsed. */
export function startScheduler(client: Client) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      for (const guild of await dueGuilds()) {
        try {
          const result = await postNextAd(client, guild);
          if (!result.ok && result.reason !== "no-campaign") {
            // Channel gone or permissions removed: wait a full period before trying again.
            console.warn(`[ads] ${guild.guild_id}: ${result.reason}`);
            await touchGuild(guild.guild_id);
          }
        } catch (err) {
          console.error(`[ads] posting in ${guild.guild_id} failed`, err);
          await touchGuild(guild.guild_id);
        }
      }
    } catch (err) {
      console.error("[ads] scheduler tick failed", err);
    } finally {
      running = false;
    }
  };
  setInterval(tick, 60_000);
  void tick();
}
