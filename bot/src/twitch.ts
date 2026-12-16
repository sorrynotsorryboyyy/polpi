/**
 * Whether a Twitch channel is live right now, through Twitch's official API.
 * Optional: needs TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET (a free app on dev.twitch.tv).
 * Without them, or if Twitch can't be reached, every channel is treated as live.
 */
const CLIENT_ID = process.env.TWITCH_CLIENT_ID ?? "";
const CLIENT_SECRET = process.env.TWITCH_CLIENT_SECRET ?? "";
const CACHE_MS = 2 * 60_000;

let appToken: { value: string; expires: number } | null = null;
const liveCache = new Map<string, { live: boolean; at: number }>();

export const twitchConfigured = () => Boolean(CLIENT_ID && CLIENT_SECRET);

async function token() {
  if (appToken && appToken.expires > Date.now() + 60_000) return appToken.value;
  const res = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: "client_credentials" }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Twitch token: ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  appToken = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return appToken.value;
}

export async function isLive(channel: string) {
  if (!twitchConfigured()) return true;
  const cached = liveCache.get(channel);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.live;
  try {
    const res = await fetch(`https://api.twitch.tv/helix/streams?user_login=${encodeURIComponent(channel)}`, {
      headers: { "Client-Id": CLIENT_ID, Authorization: `Bearer ${await token()}` },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 401) appToken = null;
    if (!res.ok) throw new Error(`Twitch streams: ${res.status}`);
    const data = (await res.json()) as { data: unknown[] };
    const live = data.data.length > 0;
    liveCache.set(channel, { live, at: Date.now() });
    return live;
  } catch (err) {
    console.warn("[twitch] live check failed", err);
    return true;
  }
}
