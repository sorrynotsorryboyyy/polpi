import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import { DISCORD_CLIENT_ID } from "./bot";
import { isOwner } from "./owner";

/**
 * Server admins sign in with Discord (scopes identify + guilds) to reach their dashboard.
 * The cookie only holds a random session id; the session row keeps the Discord token so the
 * list of servers the person manages can be refreshed (every few minutes) without signing in again.
 */

export const SESSION_COOKIE = "polpi_session";
export const STATE_COOKIE = "polpi_oauth";
const SESSION_DAYS = 7;
const GUILDS_TTL_MS = 5 * 60_000;
const MANAGE_GUILD = BigInt(0x20);
const ADMINISTRATOR = BigInt(0x8);

export type DiscordGuild = { id: string; name: string; icon: string | null; owner: boolean; permissions: string };
export type ManagedGuild = { id: string; name: string; icon: string | null };
export type Session = { id: string; userId: string; username: string; avatar: string | null };

type SessionRow = {
  id: string;
  user_id: string;
  username: string;
  avatar: string | null;
  access_token: string;
  guilds: DiscordGuild[];
  guilds_at: Date;
};

export const redirectUri = (origin: string) => `${origin}/api/auth/callback`;

export function authorizeUrl(origin: string, state: string) {
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri(origin),
    scope: "identify guilds",
    state,
    prompt: "none",
  });
  return `https://discord.com/oauth2/authorize?${params}`;
}

/** Exchanges the code Discord sent back for a token, then creates the session. Returns its id. */
export async function signIn(code: string, origin: string) {
  const secret = process.env.DISCORD_CLIENT_SECRET;
  if (!secret) throw new Error("DISCORD_CLIENT_SECRET is not set");
  const tokenRes = await fetch("https://discord.com/api/v10/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: DISCORD_CLIENT_ID,
      client_secret: secret,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(origin),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!tokenRes.ok) return null;
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const me = await discord<{ id: string; username: string; global_name: string | null; avatar: string | null }>("/users/@me", access_token);
  const guilds = await discord<DiscordGuild[]>("/users/@me/guilds", access_token);
  if (!me || !guilds) return null;

  const id = randomBytes(32).toString("base64url");
  const pool = await db();
  await pool.query(
    `INSERT INTO web_sessions (id, user_id, username, avatar, access_token, guilds, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(days => $7::int))`,
    [id, me.id, me.global_name || me.username, me.avatar, access_token, JSON.stringify(guilds), SESSION_DAYS]
  );
  // Old sessions are cleaned up from time to time.
  await pool.query(`DELETE FROM web_sessions WHERE expires_at < now()`).catch(() => {});
  return { id, maxAge: SESSION_DAYS * 86400 };
}

async function discord<T>(path: string, token: string): Promise<T | null> {
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  return res.ok ? ((await res.json()) as T) : null;
}

async function sessionRow(): Promise<SessionRow | null> {
  const id = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!id || id.length > 100) return null;
  const pool = await db();
  const { rows } = await pool.query<SessionRow>(
    `SELECT id, user_id, username, avatar, access_token, guilds, guilds_at FROM web_sessions WHERE id = $1 AND expires_at > now()`,
    [id]
  );
  return rows[0] ?? null;
}

/** The signed-in person, or null. */
export async function currentSession(): Promise<Session | null> {
  const row = await sessionRow();
  return row && { id: row.id, userId: row.user_id, username: row.username, avatar: row.avatar };
}

const canManage = (g: DiscordGuild) => {
  if (g.owner) return true;
  const perms = BigInt(g.permissions ?? "0");
  return (perms & MANAGE_GUILD) !== BigInt(0) || (perms & ADMINISTRATOR) !== BigInt(0);
};

/**
 * The servers the signed-in person can manage (Manage Server or Administrator), refreshed from
 * Discord when older than a few minutes. Null when not signed in or the Discord access was revoked.
 */
export async function managedGuilds(): Promise<{ session: Session; guilds: ManagedGuild[] } | null> {
  const row = await sessionRow();
  if (!row) return null;
  let guilds = row.guilds;
  if (Date.now() - new Date(row.guilds_at).getTime() > GUILDS_TTL_MS) {
    const fresh = await discord<DiscordGuild[]>("/users/@me/guilds", row.access_token).catch(() => null);
    if (fresh) {
      guilds = fresh;
      const pool = await db();
      await pool.query(`UPDATE web_sessions SET guilds = $2, guilds_at = now() WHERE id = $1`, [row.id, JSON.stringify(fresh)]);
    }
  }
  return {
    session: { id: row.id, userId: row.user_id, username: row.username, avatar: row.avatar },
    guilds: guilds.filter(canManage).map(({ id, name, icon }) => ({ id, name, icon })),
  };
}

/** The signed-in person if they can manage this server (or are on the Polpi team), else null. */
export async function adminOf(guildId: string) {
  const data = await managedGuilds();
  if (!data) return null;
  const guild = data.guilds.find((g) => g.id === guildId);
  if (guild) return { session: data.session, guild };
  if (!isOwner(data.session.userId)) return null;
  // The team can open any server that has Polpi, from the admin space.
  const pool = await db();
  const { rows } = await pool
    .query<{ name: string | null }>(`SELECT name FROM guilds WHERE guild_id = $1 AND left_at IS NULL`, [guildId])
    .catch(() => ({ rows: [] as { name: string | null }[] }));
  return rows[0] ? { session: data.session, guild: { id: guildId, name: rows[0].name ?? guildId, icon: null } } : null;
}

export async function signOut() {
  const id = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!id) return;
  const pool = await db();
  await pool.query(`DELETE FROM web_sessions WHERE id = $1`, [id]);
}

export const guildIcon = (g: { id: string; icon: string | null }) =>
  g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=96` : null;
