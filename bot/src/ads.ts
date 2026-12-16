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
import { COLORS, ICON_URL, PUBLIC_URL } from "./ui.ts";
import { asLang, texts, type Lang } from "./i18n.ts";
import { earnForPost } from "./points.ts";
import { thumbnail, twitchChannel } from "./video.ts";
import { isLive } from "./twitch.ts";
import { dueGuilds, nextCampaignsFor, recordPost, touchGuild, trackingCode, type Campaign, type Guild } from "./store.ts";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");

/** Permissions the bot needs in the ad channel. */
export const NEEDED = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.EmbedLinks,
] as const;

/**
 * The sponsored message: an embed clearly marked as an ad, a link button to the tracking URL,
 * and a discreet button to Polpi's site (how other advertisers and servers discover Polpi).
 */
export function adMessage(campaign: Omit<Campaign, "report_token">, link: string, lang: Lang) {
  const text = texts[lang].ad;
  const embed = new EmbedBuilder()
    .setColor(COLORS.brand)
    .setTitle(campaign.title)
    .setURL(link)
    .setDescription(campaign.description)
    .setFooter({ text: text.sponsored, iconURL: ICON_URL })
    .setTimestamp();
  if (campaign.author) embed.setAuthor({ name: campaign.author, url: link });
  // A video campaign without its own image shows the video's thumbnail.
  const image = campaign.image_url ?? thumbnail(campaign);
  if (image) embed.setImage(image);

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel(campaign.button_label || (twitchChannel(campaign) ? text.live : campaign.video_id ? text.watch : text.button))
      .setEmoji(twitchChannel(campaign) ? "🔴" : campaign.video_id ? "▶️" : "👉")
      .setURL(link),
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(text.about).setEmoji("🐙").setURL(`${PUBLIC_URL}/${lang}#advertisers`),
  );
  return { embeds: [embed], components: [row] };
}

export type PostResult =
  | { ok: true; campaign: Campaign; url: string }
  | { ok: false; reason: "no-campaign" | "no-channel" | "no-permission" };

/**
 * Posts the next campaign in a server's ad channel and records it.
 * Automatic posts earn the server Polpi points; /publier (auto = false) is a test and earns none.
 */
export async function postNextAd(client: Client, guild: Guild, { auto = false } = {}): Promise<PostResult> {
  // A Twitch live campaign is only shown while the channel is live.
  let campaign: Campaign | null = null;
  for (const candidate of await nextCampaignsFor(guild)) {
    const channel = twitchChannel(candidate);
    if (channel && !(await isLive(channel))) continue;
    campaign = candidate;
    break;
  }
  if (!campaign) return { ok: false, reason: "no-campaign" };

  const channel = guild.channel_id ? await client.channels.fetch(guild.channel_id).catch(() => null) : null;
  if (!channel || !(channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement)) {
    return { ok: false, reason: "no-channel" };
  }
  const textChannel = channel as GuildTextBasedChannel;
  const me = textChannel.guild.members.me;
  if (!me || !textChannel.permissionsFor(me).has([...NEEDED])) return { ok: false, reason: "no-permission" };

  const code = await trackingCode(campaign.id, guild.guild_id);
  const lang = asLang(guild.lang);
  // A video is watched on Polpi's own page, which measures the time really watched; other links redirect.
  const url = campaign.video_id ? `${SITE_URL}/${lang}/w/${code}` : `${SITE_URL}/c/${code}`;
  const message = await textChannel.send(adMessage(campaign, url, lang));

  const postId = await recordPost(campaign.id, guild.guild_id, textChannel.id, message.id, textChannel.guild.memberCount ?? null);
  if (auto) await earnForPost(guild.guild_id, postId);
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
          const result = await postNextAd(client, guild, { auto: true });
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
