import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  type ButtonInteraction,
  type Client,
  type GuildTextBasedChannel,
} from "discord.js";
import { pool } from "./db.ts";
import { NEEDED, adMessage } from "./ads.ts";
import { asLang, texts, type Lang } from "./i18n.ts";
import { getCampaign, getGuild, type Campaign, type Guild } from "./store.ts";

/**
 * Ad control. Each server can refuse any campaign (it is then never shown there), and with a
 * review channel (/controle validation) it only shows the campaigns its admins accepted:
 * every new campaign is sent to that channel with Accept / Refuse buttons.
 */

export type ReviewStatus = "pending" | "approved" | "rejected";

// ---- Data ----

export async function setReviewChannel(guildId: string, channelId: string | null) {
  await pool.query(`UPDATE guilds SET review_channel_id = $2 WHERE guild_id = $1`, [guildId, channelId]);
}

/** Campaigns this server could show, with its decision on each (newest first). */
export async function campaignsFor(guild: Pick<Guild, "guild_id" | "theme">, onlyUnreviewed = false, limit = 25) {
  const { rows } = await pool.query<Campaign & { status: ReviewStatus | null }>(
    `SELECT c.*, r.status FROM campaigns c
     LEFT JOIN guild_reviews r ON r.campaign_id = c.id AND r.guild_id = $1
     WHERE c.active AND (c.theme IS NULL OR c.theme = $2)
       AND (c.source_guild_id IS NULL OR c.source_guild_id <> $1)
       AND (c.max_posts IS NULL OR (SELECT COUNT(*) FROM posts a WHERE a.campaign_id = c.id) < c.max_posts)
       AND ($3::boolean = false OR r.status IS NULL)
     ORDER BY c.id DESC
     LIMIT $4`,
    [guild.guild_id, guild.theme, onlyUnreviewed, limit]
  );
  return rows;
}

/** Records a decision; returns false if the campaign does not exist. */
export async function decide(guildId: string, campaignId: number, status: ReviewStatus, userId: string | null) {
  const { rowCount } = await pool.query(
    `INSERT INTO guild_reviews (guild_id, campaign_id, status, decided_by, decided_at, synced_at)
     SELECT $1, id, $3, $4, CASE WHEN $3 = 'pending' THEN NULL ELSE now() END, CASE WHEN $3 = 'pending' THEN NULL ELSE now() END FROM campaigns WHERE id = $2
     ON CONFLICT (guild_id, campaign_id) DO UPDATE
       SET status = EXCLUDED.status, decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at, synced_at = EXCLUDED.decided_at`,
    [guildId, campaignId, status, userId]
  );
  return (rowCount ?? 0) > 0;
}

async function getReview(guildId: string, campaignId: number) {
  const { rows } = await pool.query<{ status: ReviewStatus; message_id: string | null; decided_by: string | null }>(
    `SELECT status, message_id, decided_by FROM guild_reviews WHERE guild_id = $1 AND campaign_id = $2`,
    [guildId, campaignId]
  );
  return rows[0] ?? null;
}

// ---- Messages ----

/** The campaign as members would see it, with the server's decision and the buttons to change it. */
export function reviewMessage(campaign: Omit<Campaign, "report_token">, lang: Lang, status: ReviewStatus, by: string | null) {
  const t = texts[lang].review;
  const ad = adMessage(campaign, campaign.url, lang);
  const state = status === "approved" ? t.approvedBy(by) : status === "rejected" ? t.rejectedBy(by) : t.pending;
  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`rev:approved:${campaign.id}`).setStyle(ButtonStyle.Success).setLabel(t.accept).setEmoji("✅")
      .setDisabled(status === "approved"),
    new ButtonBuilder().setCustomId(`rev:rejected:${campaign.id}`).setStyle(ButtonStyle.Danger).setLabel(t.refuse).setEmoji("✖️")
      .setDisabled(status === "rejected"),
  );
  return { content: `${t.header(campaign.id)}\n${state}`, embeds: ad.embeds, components: [...ad.components, buttons] };
}

async function reviewChannel(client: Client, guild: Guild) {
  if (!guild.review_channel_id) return null;
  const channel = await client.channels.fetch(guild.review_channel_id).catch(() => null);
  if (!channel || !(channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement)) return null;
  const text = channel as GuildTextBasedChannel;
  const me = text.guild.members.me;
  return me && text.permissionsFor(me).has([...NEEDED]) ? text : null;
}

/** Sends the campaigns this server has not reviewed yet to its review channel. Returns how many were sent. */
export async function sendNewReviews(client: Client, guild: Guild) {
  const channel = await reviewChannel(client, guild);
  if (!channel) return 0;
  const lang = asLang(guild.lang);
  let sent = 0;
  for (const campaign of await campaignsFor(guild, true, 5)) {
    // Claim the row first, so a campaign is never sent twice.
    const { rowCount } = await pool.query(
      `INSERT INTO guild_reviews (guild_id, campaign_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [guild.guild_id, campaign.id]
    );
    if (!rowCount) continue;
    const message = await channel.send(reviewMessage(campaign, lang, "pending", null));
    await pool.query(`UPDATE guild_reviews SET message_id = $3 WHERE guild_id = $1 AND campaign_id = $2`, [guild.guild_id, campaign.id, message.id]);
    sent++;
  }
  return sent;
}

/** Decisions taken on the website: the review message in Discord is updated to match. */
async function syncDecisions(client: Client) {
  const { rows } = await pool.query<{ guild_id: string; campaign_id: number; status: ReviewStatus; message_id: string; decided_by: string | null }>(
    `SELECT r.guild_id, r.campaign_id, r.status, r.message_id, r.decided_by FROM guild_reviews r
     WHERE r.message_id IS NOT NULL AND r.decided_at IS NOT NULL AND (r.synced_at IS NULL OR r.synced_at < r.decided_at)
     LIMIT 50`
  );
  for (const row of rows) {
    const guild = await getGuild(row.guild_id);
    const campaign = await getCampaign(row.campaign_id);
    const channel = guild && campaign ? await reviewChannel(client, guild) : null;
    if (channel && campaign && guild) {
      await channel.messages.edit(row.message_id, reviewMessage(campaign, asLang(guild.lang), row.status, row.decided_by)).catch(() => {});
    }
    await pool.query(`UPDATE guild_reviews SET synced_at = now() WHERE guild_id = $1 AND campaign_id = $2`, [row.guild_id, row.campaign_id]);
  }
}

/** Every minute: new campaigns go to the servers that review them. */
export function startReviewWatcher(client: Client) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const { rows } = await pool.query<Guild>(
        `SELECT * FROM guilds WHERE review_channel_id IS NOT NULL AND channel_id IS NOT NULL AND left_at IS NULL`
      );
      for (const guild of rows) await sendNewReviews(client, guild).catch((err) => console.warn(`[review] ${guild.guild_id}`, err));
      await syncDecisions(client);
    } catch (err) {
      console.error("[review] tick failed", err);
    } finally {
      running = false;
    }
  };
  setInterval(tick, 60_000);
  void tick();
}

/** Accept / Refuse buttons in a review channel: only for members who can manage the server. */
export async function handleReviewButton(i: ButtonInteraction) {
  if (!i.inCachedGuild()) return;
  const guild = await getGuild(i.guildId);
  const lang = asLang(guild?.lang);
  const t = texts[lang].review;
  if (!i.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
    return i.reply({ content: t.notAllowed, flags: MessageFlags.Ephemeral });
  }
  const [, status, id] = i.customId.split(":");
  const campaign = await getCampaign(Number(id));
  if (!campaign || (status !== "approved" && status !== "rejected")) return i.reply({ content: t.gone, flags: MessageFlags.Ephemeral });
  await decide(i.guildId, campaign.id, status, i.user.id);
  return i.update(reviewMessage(campaign, lang, status, i.user.id));
}

/** /controle accepter|refuser: changes a decision and updates the review message if there is one. */
export async function decideFromCommand(client: Client, guild: Guild, campaignId: number, status: ReviewStatus, userId: string) {
  const campaign = await getCampaign(campaignId);
  if (!campaign) return false;
  await decide(guild.guild_id, campaignId, status, userId);
  const review = await getReview(guild.guild_id, campaignId);
  const channel = review?.message_id ? await reviewChannel(client, guild) : null;
  if (channel && review?.message_id) {
    await channel.messages.edit(review.message_id, reviewMessage(campaign, asLang(guild.lang), status, userId)).catch(() => {});
  }
  return true;
}
