import type { Client } from "discord.js";

/**
 * Bot directories show how many servers use Polpi. Each one is updated only if its key is set:
 *   TOPGG_TOKEN  top.gg → your bot → Edit → Webhooks / API → Token
 *   DBL_TOKEN    discordbotlist.com → your bot → Edit → Admin → Token
 */
const LISTINGS = [
  {
    name: "top.gg",
    token: () => process.env.TOPGG_TOKEN,
    request: (id: string, servers: number) => ({ url: `https://top.gg/api/bots/${id}/stats`, body: { server_count: servers } }),
  },
  {
    name: "discordbotlist.com",
    token: () => process.env.DBL_TOKEN,
    request: (id: string, servers: number) => ({ url: `https://discordbotlist.com/api/v1/bots/${id}/stats`, body: { guilds: servers } }),
  },
];

let lastPosted = -1;

async function postStats(client: Client) {
  const servers = client.guilds.cache.size;
  if (!client.application || servers === lastPosted) return;
  for (const listing of LISTINGS) {
    const token = listing.token();
    if (!token) continue;
    const { url, body } = listing.request(client.application.id, servers);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: token, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) console.warn(`[listings] ${listing.name}: ${res.status}`);
    } catch (err) {
      console.warn(`[listings] ${listing.name} failed`, err);
    }
  }
  lastPosted = servers;
}

/** At start, then every 30 minutes (only when the count changed). */
export function startListingStats(client: Client) {
  if (!LISTINGS.some((l) => l.token())) return;
  void postStats(client);
  setInterval(() => void postStats(client), 30 * 60_000);
}
