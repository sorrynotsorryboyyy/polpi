/** Default minimum watch time for a video campaign, in seconds. */
export const DEFAULT_WATCH_SECONDS = Number(process.env.WATCH_SECONDS ?? 30);
export const WATCH_CHOICES = [10, 20, 30, 60];

export type Platform = "youtube" | "twitch";

const YOUTUBE_RE =
  /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;
const TWITCH_VIDEO_RE = /^https?:\/\/(?:www\.|m\.)?twitch\.tv\/(?:videos\/|[A-Za-z0-9_]{3,25}\/v\/)(\d{5,})/i;
const TWITCH_CHANNEL_RE = /^https?:\/\/(?:www\.|m\.)?twitch\.tv\/([A-Za-z0-9_]{3,25})\/?(?:[?#].*)?$/i;
// twitch.tv/<word> pages that are not channels.
const TWITCH_RESERVED = new Set(["directory", "videos", "settings", "downloads", "jobs", "search", "subscriptions", "inventory", "wallet", "drops", "friends", "messages", "p", "turbo", "store", "prime", "login", "signup"]);

/**
 * The video behind a link, or null for any other link.
 * YouTube: the video ID. Twitch: "channel/<name>" (a live channel) or "video/<id>" (a past broadcast).
 */
export function videoOf(url: string): { platform: Platform; id: string } | null {
  const link = url.trim();
  const yt = YOUTUBE_RE.exec(link);
  if (yt) return { platform: "youtube", id: yt[1] };
  const vod = TWITCH_VIDEO_RE.exec(link);
  if (vod) return { platform: "twitch", id: `video/${vod[1]}` };
  const channel = TWITCH_CHANNEL_RE.exec(link);
  if (channel && !TWITCH_RESERVED.has(channel[1].toLowerCase())) return { platform: "twitch", id: `channel/${channel[1].toLowerCase()}` };
  return null;
}

/** Kept for the YouTube-only callers and tests. */
export const youtubeId = (url: string) => {
  const v = videoOf(url);
  return v?.platform === "youtube" ? v.id : null;
};

/** Fields a campaign gets from its link: a YouTube or Twitch link becomes a video campaign with a minimum watch time. */
export function videoFields(url: string, minWatch?: number | null) {
  const video = videoOf(url);
  return {
    video_id: video?.id ?? null,
    min_watch_seconds: video ? minWatch ?? DEFAULT_WATCH_SECONDS : null,
    platform: video?.platform ?? null,
  };
}

/** The Twitch channel of a live campaign, or null. */
export const twitchChannel = (c: { platform: string | null; video_id: string | null }) =>
  c.platform === "twitch" && c.video_id?.startsWith("channel/") ? c.video_id.slice("channel/".length) : null;

/** Picture shown in the Discord ad when the campaign has none. */
export function thumbnail(c: { platform: string | null; video_id: string | null }) {
  if (!c.video_id) return null;
  if (!c.platform || c.platform === "youtube") return `https://i.ytimg.com/vi/${c.video_id}/hqdefault.jpg`;
  const channel = twitchChannel(c);
  // Twitch's live preview; the timestamp stops Discord from showing an old cached picture.
  return channel ? `https://static-cdn.jtvnw.net/previews-ttv/live_user_${channel}-640x360.jpg?t=${Date.now()}` : null;
}
