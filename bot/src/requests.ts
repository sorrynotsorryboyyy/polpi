import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  type ButtonInteraction,
  type Client,
} from "discord.js";
import { adMessage } from "./ads.ts";
import { themeLabel } from "./themes.ts";
import { card } from "./ui.ts";
import {
  approveRequest,
  markRequestNotified,
  rejectRequest,
  unnotifiedRequests,
  type CampaignRequest,
} from "./store.ts";

const OWNER_ID = process.env.OWNER_ID ?? "";
/** Each free campaign stops after this many posts across the network. */
export const FREE_MAX_POSTS = Number(process.env.FREE_MAX_POSTS ?? 300);

const KINDS: Record<string, string> = {
  youtuber: "Youtubeur / créateur",
  brand: "Marque / produit",
  server: "Serveur Discord",
  other: "Autre",
};

/**
 * A request as the owner reviews it: who sent it, then the ad exactly as members will see it,
 * then Accept / Reject buttons.
 */
export function requestMessage(request: CampaignRequest) {
  const info = card(`📬 Demande de campagne gratuite #${request.id}`).addFields(
    { name: "Annonceur", value: `${request.name}\n${request.email}`, inline: true },
    { name: "Type", value: KINDS[request.kind] ?? request.kind, inline: true },
    { name: "Thème ciblé", value: themeLabel(request.theme), inline: true },
  );
  const preview = adMessage(
    { ...request, id: 0, author: request.name, button_label: null, active: true, max_posts: FREE_MAX_POSTS },
    request.url,
    request.lang === "en" ? "en" : "fr",
  );
  const decision = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`req:approve:${request.id}`).setStyle(ButtonStyle.Success).setLabel("Accepter").setEmoji("✅"),
    new ButtonBuilder().setCustomId(`req:reject:${request.id}`).setStyle(ButtonStyle.Danger).setLabel("Refuser").setEmoji("✖️"),
  );
  return { embeds: [info, ...preview.embeds], components: [...preview.components, decision] };
}

/** Sends new requests to the owner in private messages. A request that cannot be sent is retried next time. */
async function notifyOwner(client: Client) {
  const requests = await unnotifiedRequests();
  if (requests.length === 0) return;
  const owner = await client.users.fetch(OWNER_ID);
  for (const request of requests) {
    await owner.send(requestMessage(request));
    await markRequestNotified(request.id);
  }
}

/** Checks for new requests every minute. */
export function startRequestWatcher(client: Client) {
  if (!OWNER_ID) {
    console.warn("OWNER_ID is not set: free campaign requests from the website won't be sent to you.");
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
  void tick();
  setInterval(tick, 60_000);
}

/** Accept / Reject buttons on a request. */
export async function handleRequestButton(i: ButtonInteraction) {
  if (!OWNER_ID || i.user.id !== OWNER_ID) {
    return i.reply({ content: "Réservé à l'équipe Polpi.", flags: MessageFlags.Ephemeral });
  }
  const [, action, rawId] = i.customId.split(":");
  const id = Number(rawId);

  if (action === "approve") {
    const done = await approveRequest(id, FREE_MAX_POSTS);
    if (!done) return i.reply({ content: `La demande #${id} a déjà été traitée.`, flags: MessageFlags.Ephemeral });
    const { request, campaign } = done;
    return i.update({
      content:
        `✅ **Acceptée** : campagne **#${campaign.id}**, diffusée jusqu'à ${FREE_MAX_POSTS} affichages` +
        ` (${themeLabel(campaign.theme)}).\nPréviens l'annonceur : ${request.email}`,
      components: [],
    });
  }

  if (action === "reject") {
    const done = await rejectRequest(id);
    if (!done) return i.reply({ content: `La demande #${id} a déjà été traitée.`, flags: MessageFlags.Ephemeral });
    return i.update({
      content: `✖️ **Refusée**. La place gratuite est de nouveau disponible.\nTu peux expliquer pourquoi à l'annonceur : ${done.email}`,
      components: [],
    });
  }
}
