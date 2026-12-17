import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  type ButtonInteraction,
  type Client,
} from "discord.js";
import { adMessage } from "./ads.ts";
import { asLang, texts } from "./i18n.ts";
import { themeLabel } from "./themes.ts";
import { card, reportUrl } from "./ui.ts";
import { videoFields } from "./video.ts";
import {
  approveRequest,
  markRequestNotified,
  rejectRequest,
  unnotifiedRequests,
  type CampaignRequest,
} from "./store.ts";
import {
  approvePromo,
  claimWebDecisions,
  markPromoNotified,
  rejectPromo,
  unnotifiedPromos,
  type PromoRequest,
} from "./points.ts";

const OWNER_ID = process.env.OWNER_ID ?? "";
/** Each free campaign stops after this many posts across the network. */
export const FREE_MAX_POSTS = Number(process.env.FREE_MAX_POSTS ?? 300);

const KINDS: Record<string, string> = {
  youtuber: "Youtubeur / créateur",
  brand: "Marque / produit",
  server: "Serveur Discord",
  other: "Autre",
};

function decisionRow(prefix: "req" | "promo", id: number) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`${prefix}:approve:${id}`).setStyle(ButtonStyle.Success).setLabel("Accepter").setEmoji("✅"),
    new ButtonBuilder().setCustomId(`${prefix}:reject:${id}`).setStyle(ButtonStyle.Danger).setLabel("Refuser").setEmoji("✖️"),
  );
}

/** A free campaign from the website as the owner reviews it: who sent it, the ad as members will see it, Accept / Reject. */
export function requestMessage(request: CampaignRequest) {
  const info = card(`📬 Demande de campagne gratuite #${request.id}`).addFields(
    { name: "Annonceur", value: `${request.name}\n${request.email}`, inline: true },
    { name: "Type", value: KINDS[request.kind] ?? request.kind, inline: true },
    { name: "Thème ciblé", value: themeLabel(request.theme), inline: true },
  );
  const preview = adMessage(
    { ...request, id: 0, author: request.name, button_label: null, active: true, max_posts: FREE_MAX_POSTS, ...videoFields(request.url) },
    request.url,
    asLang(request.lang),
  );
  return { embeds: [info, ...preview.embeds], components: [...preview.components, decisionRow("req", request.id)] };
}

/** A /promouvoir campaign paid with a server's points, as the owner reviews it. */
export function promoMessage(request: PromoRequest) {
  const info = card(`🐙 Campagne /promouvoir #${request.id}`).addFields(
    { name: "Serveur", value: `${request.guild_name ?? request.guild_id}\n<@${request.user_id}>`, inline: true },
    { name: "Points", value: `${request.points} (= ${request.points} affichages)`, inline: true },
    { name: "Thème ciblé", value: themeLabel(request.theme), inline: true },
  );
  const preview = adMessage(
    { ...request, id: 0, author: request.guild_name ?? null, button_label: null, active: true, max_posts: request.points, ...videoFields(request.url) },
    request.url,
    asLang(request.lang),
  );
  return { embeds: [info, ...preview.embeds], components: [...preview.components, decisionRow("promo", request.id)] };
}

/** Sends new requests to the owner in private messages. A request that cannot be sent is retried next time. */
async function notifyOwner(client: Client) {
  const [requests, promos] = await Promise.all([unnotifiedRequests(), unnotifiedPromos()]);
  if (requests.length === 0 && promos.length === 0) return;
  const owner = await client.users.fetch(OWNER_ID);
  for (const request of requests) {
    await owner.send(requestMessage(request));
    await markRequestNotified(request.id);
  }
  for (const promo of promos) {
    await owner.send(promoMessage(promo));
    await markPromoNotified(promo.id);
  }
}

/** Requests decided in the website's admin space: the admin who sent the /promouvoir campaign is told, as with the buttons. */
async function tellWebDecisions(client: Client) {
  for (const r of await claimWebDecisions()) {
    const t = texts[asLang(r.lang)].promo;
    const text = r.status === "approved"
      ? `${t.approved(r.title, r.points, r.guild_name ?? "")}${r.report_token ? `\n\n📊 ${t.report} ${reportUrl(r.report_token, r.lang)}` : ""}`
      : t.rejected(r.title, r.points, r.guild_name ?? "");
    await tellSender(client, r.user_id, text);
  }
}

/** Checks for new requests every minute. */
export function startRequestWatcher(client: Client) {
  if (!OWNER_ID) {
    console.warn("OWNER_ID is not set: campaign requests won't be sent to you.");
    return;
  }
  let warned = false;
  const tick = () =>
    notifyOwner(client).then(
      () => (warned = false),
      (err) => {
        if (!warned) console.error("[requests] could not send requests to the owner (are your DMs open?)", err);
        warned = true;
      },
    );
  const tellTick = () => tellWebDecisions(client).catch((err) => console.error("[requests] could not tell senders", err));
  void tick();
  void tellTick();
  setInterval(() => {
    void tick();
    void tellTick();
  }, 60_000);
}

/** Tells the admin who sent a /promouvoir campaign what was decided (if their private messages are open). */
async function tellSender(client: Client, userId: string, text: string) {
  try {
    const user = await client.users.fetch(userId);
    await user.send({ embeds: [card("Polpi", text)] });
    return true;
  } catch {
    return false;
  }
}

/** Accept / Reject buttons on a request. */
export async function handleRequestButton(i: ButtonInteraction) {
  if (!OWNER_ID || i.user.id !== OWNER_ID) {
    return i.reply({ content: "Réservé à l'équipe Polpi.", flags: MessageFlags.Ephemeral });
  }
  const [kind, action, rawId] = i.customId.split(":");
  const id = Number(rawId);
  const already = () => i.reply({ content: `Cette demande (#${id}) a déjà été traitée.`, flags: MessageFlags.Ephemeral });

  if (kind === "req" && action === "approve") {
    const done = await approveRequest(id, FREE_MAX_POSTS);
    if (!done) return already();
    const { request, campaign } = done;
    return i.update({
      content:
        `✅ **Acceptée** : campagne **#${campaign.id}**, diffusée jusqu'à ${FREE_MAX_POSTS} affichages` +
        ` (${themeLabel(campaign.theme)}).\nPréviens l'annonceur : ${request.email}` +
        `\n📊 Lien de ses résultats, à lui envoyer : ${reportUrl(campaign.report_token, request.lang)}`,
      components: [],
    });
  }

  if (kind === "req" && action === "reject") {
    const done = await rejectRequest(id);
    if (!done) return already();
    return i.update({
      content: `✖️ **Refusée**. La place gratuite est de nouveau disponible.\nTu peux expliquer pourquoi à l'annonceur : ${done.email}`,
      components: [],
    });
  }

  if (kind === "promo" && action === "approve") {
    const done = await approvePromo(id);
    if (!done) return already();
    const { request, campaign } = done;
    const t = texts[asLang(request.lang)].promo;
    const report = reportUrl(campaign.report_token, request.lang);
    const told = await tellSender(i.client, request.user_id, `${t.approved(request.title, request.points, request.guild_name ?? "")}\n\n📊 ${t.report} ${report}`);
    return i.update({
      content:
        `✅ **Acceptée** : campagne **#${campaign.id}**, diffusée ${request.points} fois sur les autres serveurs` +
        ` (${themeLabel(campaign.theme)}).` + (told ? "\nL'admin du serveur a été prévenu." : `\n⚠️ Impossible de prévenir <@${request.user_id}> en privé.`),
      components: [],
    });
  }

  if (kind === "promo" && action === "reject") {
    const done = await rejectPromo(id);
    if (!done) return already();
    const t = texts[asLang(done.lang)].promo;
    const guildName = i.client.guilds.cache.get(done.guild_id)?.name ?? "";
    const told = await tellSender(i.client, done.user_id, t.rejected(done.title, done.points, guildName));
    return i.update({
      content:
        `✖️ **Refusée** : ${done.points} points rendus au serveur.` +
        (told ? "\nL'admin du serveur a été prévenu." : `\n⚠️ Impossible de prévenir <@${done.user_id}> en privé.`),
      components: [],
    });
  }
}
