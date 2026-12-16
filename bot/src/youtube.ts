/** Default minimum watch time for a YouTube campaign, in seconds. */
export const DEFAULT_WATCH_SECONDS = Number(process.env.WATCH_SECONDS ?? 30);
export const WATCH_CHOICES = [10, 20, 30, 60];

const YOUTUBE_RE =
  /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;

/** The video ID of a YouTube link (watch, youtu.be, shorts, live), or null for any other link. */
export function youtubeId(url: string) {
  return YOUTUBE_RE.exec(url.trim())?.[1] ?? null;
}

/** Fields a campaign gets from its link: a YouTube link becomes a video campaign with a minimum watch time. */
export function videoFields(url: string, minWatch?: number | null) {
  const video_id = youtubeId(url);
  return { video_id, min_watch_seconds: video_id ? minWatch ?? DEFAULT_WATCH_SECONDS : null };
}

export const thumbnail = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
