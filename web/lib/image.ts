import "server-only";

/**
 * Whether a link points to an image file Discord can show (and not to a web page,
 * which is what "copy link" on Google Images usually gives).
 * Only public http(s) addresses are fetched; the check gives up after 5 seconds.
 */
export async function isImageUrl(link: string) {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(url.protocol) || isPrivateHost(url.hostname)) return false;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)" },
    });
    await res.body?.cancel();
    return res.ok && (res.headers.get("content-type") ?? "").startsWith("image/");
  } catch {
    return false;
  }
}

function isPrivateHost(host: string) {
  return (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(127|10|0)\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host) ||
    host.startsWith("[")
  );
}
