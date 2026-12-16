import "server-only";
import { createHash } from "node:crypto";

// Link previews and crawlers aren't people: never count them.
const NOT_A_PERSON = /bot|crawl|spider|preview|slurp|facebookexternalhit|embed|headless|phantom|puppeteer|playwright|selenium/i;

const salt = () => process.env.CLICK_SALT ?? process.env.ADMIN_TOKEN ?? "";
const hash = (value: string) => createHash("sha256").update(`${value}|${salt()}`).digest("hex").slice(0, 32);

/**
 * Who is visiting, without keeping who they are: one-way fingerprints of IP + browser (visitor)
 * and of the IP alone (to cap views from one connection). The raw IP is never stored.
 */
export function visitorOf(headers: Headers) {
  const agent = headers.get("user-agent") ?? "";
  const ip = headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  return {
    ip,
    isPerson: agent.length > 0 && !NOT_A_PERSON.test(agent),
    visitor: hash(`${ip}|${agent}`),
    ipHash: hash(`ip:${ip}`),
  };
}
