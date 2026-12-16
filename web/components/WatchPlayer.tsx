"use client";

import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/dictionaries/fr";

/* Minimal typings for the two scripts loaded below (YouTube IFrame API, Cloudflare Turnstile). */
type YTPlayer = { getCurrentTime(): number; destroy(): void };
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
      events: { onStateChange: (e: { data: number }) => void };
    }
  ) => YTPlayer;
};
type TwitchPlayerInstance = { addEventListener(event: string, cb: () => void): void };
type TwitchNamespace = {
  Player: (new (id: string, opts: Record<string, unknown>) => TwitchPlayerInstance) & Record<
    "PLAYING" | "PAUSE" | "ENDED" | "OFFLINE" | "ONLINE",
    string
  >;
};
type Turnstile = {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
};
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
    turnstile?: Turnstile;
    Twitch?: TwitchNamespace;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const BEAT_MS = 5000;
const PLAYING = 1;
const ENDED = 0;
const PAUSED = 2;

type Status = "idle" | "playing" | "paused" | "failed" | "offline";

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.appendChild(script);
  });
}

const fill = (text: string, values: Record<string, number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/**
 * The sponsored video, played in YouTube's or Twitch's own player. Once the visitor presses play, the page
 * reports every 5 s where the video is and whether the page was in view; the server decides how
 * many seconds count. Nothing is rewarded and nothing is locked: the visitor can leave anytime.
 */
export function WatchPlayer({
  code,
  platform,
  videoId,
  min,
  url,
  t,
}: {
  code: string;
  platform: "youtube" | "twitch";
  /** YouTube: video ID. Twitch: "channel/<name>" or "video/<id>". */
  videoId: string;
  min: number;
  url: string;
  t: Dictionary["watch"];
}) {
  const [status, setStatus] = useState<Status>("idle");
  const [watched, setWatched] = useState(0);
  const [qualified, setQualified] = useState(false);

  const frame = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const captcha = useRef<HTMLDivElement>(null);
  // Where playback is, in seconds: the YouTube position, or for Twitch the seconds played on this page
  // (a live stream has no reliable position). Either way the server caps it by its own clock.
  const player = useRef<{ position(): number; destroy(): void } | null>(null);
  const frameId = `player-${code}`;
  const session = useRef<string | null>(null);
  const starting = useRef<Promise<void> | null>(null);
  const token = useRef<string | null>(null);
  const inView = useRef(true);
  // Whether the page stayed visible and in view since the last report.
  const seenSinceBeat = useRef(true);

  useEffect(() => {
    let cancelled = false;
    let widget: string | null = null;

    async function sendBeat() {
      const id = session.current;
      if (!id || !player.current) return;
      const visible = seenSinceBeat.current && document.visibilityState === "visible" && inView.current;
      seenSinceBeat.current = document.visibilityState === "visible" && inView.current;
      try {
        const res = await fetch("/api/watch/beat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, position: player.current.position(), visible }),
          keepalive: true,
        });
        if (res.status === 410) session.current = null; // Expired: a new session starts on the next play.
        if (!res.ok) return;
        const data = (await res.json()) as { watched: number; qualified: boolean };
        if (cancelled) return;
        setWatched(data.watched);
        if (data.qualified) setQualified(true);
      } catch {
        // Network hiccup: the next report catches up (the server credits real time only).
      }
    }

    async function waitForToken() {
      if (!SITE_KEY) return "";
      for (let i = 0; i < 60 && !token.current; i++) await new Promise((r) => setTimeout(r, 250));
      return token.current ?? "";
    }

    function ensureSession() {
      if (session.current || starting.current) return;
      starting.current = (async () => {
        try {
          const res = await fetch("/api/watch/start", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code, token: await waitForToken() }),
          });
          token.current = null; // A token works only once.
          if (widget && window.turnstile) window.turnstile.reset(widget);
          if (!res.ok) {
            if (res.status === 403 && !cancelled) setStatus("failed");
            return;
          }
          const data = (await res.json()) as { id: string };
          session.current = data.id;
          await sendBeat(); // Sets the starting point right away.
        } finally {
          starting.current = null;
        }
      })();
    }

    function onPlaying() {
      ensureSession();
      setStatus((s) => (s === "failed" ? s : "playing"));
    }
    function onPaused() {
      void sendBeat(); // Count the seconds just before the pause.
      setStatus((s) => (s === "failed" || s === "offline" ? s : "paused"));
    }

    if (platform === "youtube") {
      // YouTube's official player.
      const createPlayer = () => {
        if (cancelled || !frame.current || !window.YT?.Player) return;
        const yt: YTPlayer = new window.YT.Player(frame.current, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, origin: window.location.origin },
          events: {
            onStateChange: (e) => {
              if (e.data === PLAYING) onPlaying();
              else if (e.data === PAUSED || e.data === ENDED) onPaused();
            },
          },
        });
        player.current = { position: () => yt.getCurrentTime(), destroy: () => yt.destroy() };
      };
      if (window.YT?.Player) createPlayer();
      else {
        window.onYouTubeIframeAPIReady = createPlayer;
        loadScript("https://www.youtube.com/iframe_api").catch(() => setStatus("failed"));
      }
    } else {
      // Twitch's official player. It only runs on the domains given in `parent`.
      let played = 0;
      let since: number | null = null;
      const stop = () => {
        if (since !== null) played += (performance.now() - since) / 1000;
        since = null;
      };
      loadScript("https://player.twitch.tv/js/embed/v1.js")
        .then(() => {
          const Twitch = window.Twitch;
          if (cancelled || !Twitch?.Player || !frame.current) return;
          const [kind, id] = videoId.split("/");
          const tw = new Twitch.Player(frameId, {
            width: "100%",
            height: "100%",
            parent: [window.location.hostname],
            autoplay: false,
            muted: false,
            ...(kind === "channel" ? { channel: id } : { video: id }),
          });
          player.current = {
            position: () => played + (since !== null ? (performance.now() - since) / 1000 : 0),
            destroy: () => frame.current?.replaceChildren(),
          };
          tw.addEventListener(Twitch.Player.PLAYING, () => {
            if (since === null) since = performance.now();
            onPlaying();
          });
          tw.addEventListener(Twitch.Player.PAUSE, () => {
            stop();
            onPaused();
          });
          tw.addEventListener(Twitch.Player.ENDED, () => {
            stop();
            onPaused();
          });
          tw.addEventListener(Twitch.Player.OFFLINE, () => {
            stop();
            onPaused();
            if (!cancelled) setStatus("offline");
          });
        })
        .catch(() => setStatus("failed"));
    }

    // Cloudflare Turnstile: invisible unless Cloudflare needs the visitor to tick a box.
    if (SITE_KEY) {
      loadScript("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit")
        .then(async () => {
          for (let i = 0; i < 40 && !window.turnstile; i++) await new Promise((r) => setTimeout(r, 100));
          if (cancelled || !captcha.current || !window.turnstile) return;
          widget = window.turnstile.render(captcha.current, {
            sitekey: SITE_KEY,
            appearance: "interaction-only",
            callback: (value: string) => (token.current = value),
            "expired-callback": () => {
              token.current = null;
              if (widget) window.turnstile?.reset(widget);
            },
            "error-callback": () => setStatus("failed"),
          });
        })
        .catch(() => setStatus("failed"));
    }

    // Time counts only while the page is visible and the player is mostly on screen.
    const onVisibility = () => {
      if (document.visibilityState !== "visible") seenSinceBeat.current = false;
    };
    document.addEventListener("visibilitychange", onVisibility);
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView.current = entry.intersectionRatio >= 0.5;
        if (!inView.current) seenSinceBeat.current = false;
      },
      { threshold: [0, 0.5, 1] }
    );
    if (wrapper.current) observer.observe(wrapper.current);

    const timer = setInterval(() => void sendBeat(), BEAT_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (widget) window.turnstile?.remove(widget);
      player.current?.destroy();
    };
  }, [code, platform, videoId, frameId]);

  const shown = Math.min(watched, min);
  const message =
    status === "failed"
      ? t.failed
      : status === "offline" && !qualified
        ? t.offline
      : qualified
        ? t.done
        : status === "idle"
          ? fill(t.pressPlay, { min })
          : fill(t.progress, { s: shown, min });

  return (
    <div className="grid gap-4">
      <div ref={wrapper} className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
        <div ref={frame} id={frameId} className="h-full w-full" />
      </div>

      <div className="rounded-2xl bg-brand-soft px-4 py-3">
        <div className="h-2 overflow-hidden rounded-full bg-surface" aria-hidden="true">
          <div
            className="h-full rounded-full bg-octo transition-[width] duration-700"
            style={{ width: `${(qualified ? 1 : shown / min) * 100}%` }}
          />
        </div>
        <p className="mt-2 text-center text-sm font-bold" role="status" aria-live="polite">
          {message}
        </p>
        {status === "paused" && !qualified && <p className="mt-1 text-center text-xs text-muted">{t.paused}</p>}
      </div>

      <div ref={captcha} className="flex justify-center empty:hidden" />

      <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-primary justify-self-center px-6 py-3">
        {platform === "twitch" ? `🔴 ${t.openTwitch}` : `▶️ ${t.open}`}
      </a>
    </div>
  );
}
