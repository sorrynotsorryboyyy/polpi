/** Same rules as the bot (bot/src/video.ts): a YouTube or Twitch link makes a video campaign. */
export const DEFAULT_WATCH_SECONDS = 30;
export const WATCH_CHOICES = [10, 20, 30, 60];

const YOUTUBE_RE =
  /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;
const TWITCH_VIDEO_RE = /^https?:\/\/(?:www\.|m\.)?twitch\.tv\/(?:videos\/|[A-Za-z0-9_]{3,25}\/v\/)(\d{5,})/i;
const TWITCH_CHANNEL_RE = /^https?:\/\/(?:www\.|m\.)?twitch\.tv\/([A-Za-z0-9_]{3,25})\/?(?:[?#].*)?$/i;
const TWITCH_RESERVED = new Set(["directory", "videos", "settings", "downloads", "jobs", "search", "subscriptions", "inventory", "wallet", "drops", "friends", "messages", "p", "turbo", "store", "prime", "login", "signup"]);

export function videoOf(url: string): { platform: "youtube" | "twitch"; id: string } | null {
  const link = url.trim();
  const yt = YOUTUBE_RE.exec(link);
  if (yt) return { platform: "youtube", id: yt[1] };
  const vod = TWITCH_VIDEO_RE.exec(link);
  if (vod) return { platform: "twitch", id: `video/${vod[1]}` };
  const channel = TWITCH_CHANNEL_RE.exec(link);
  if (channel && !TWITCH_RESERVED.has(channel[1].toLowerCase())) return { platform: "twitch", id: `channel/${channel[1].toLowerCase()}` };
  return null;
}

/** [video_id, min_watch_seconds, platform] for a campaign's link. */
export function videoFields(url: string, minWatch?: number | null): [string | null, number | null, string | null] {
  const video = videoOf(url);
  return [video?.id ?? null, video ? minWatch ?? DEFAULT_WATCH_SECONDS : null, video?.platform ?? null];
}
