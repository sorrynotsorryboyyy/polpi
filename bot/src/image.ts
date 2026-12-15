/**
 * Whether a link points to an image file Discord can show, and not to a web page
 * (what "copy link" on Google Images usually gives). Short timeout: Discord expects
 * a reply to a command within 3 seconds.
 */
export async function isImageUrl(link: string, timeoutMs = 2500) {
  try {
    const res = await fetch(link, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)" },
    });
    await res.body?.cancel();
    return res.ok && (res.headers.get("content-type") ?? "").startsWith("image/");
  } catch {
    return false;
  }
}
