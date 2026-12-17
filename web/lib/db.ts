import "server-only";
import { Pool } from "pg";

const globalForDb = globalThis as unknown as { pool?: Pool; ready?: Promise<void> };

function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  if (!globalForDb.pool) {
    globalForDb.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    });
  }
  return globalForDb.pool;
}

/** Returns a pool once the site's tables exist (created on first use). campaign_requests is also created by the bot. */
export async function db() {
  const pool = getPool();
  globalForDb.ready ??= pool
    .query(
      `CREATE TABLE IF NOT EXISTS waitlist (
        id            SERIAL PRIMARY KEY,
        email         TEXT NOT NULL,
        discord_user  TEXT,
        server_name   TEXT NOT NULL,
        server_invite TEXT,
        member_range  TEXT NOT NULL,
        theme         TEXT NOT NULL,
        lang          TEXT NOT NULL,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (email, server_name)
      );
      ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS guild_id TEXT;
      ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS member_count INTEGER;
      ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS member_count_at TIMESTAMPTZ;
      CREATE TABLE IF NOT EXISTS advertisers (
        id          SERIAL PRIMARY KEY,
        email       TEXT NOT NULL UNIQUE,
        name        TEXT NOT NULL,
        kind        TEXT NOT NULL,
        link        TEXT,
        budget      TEXT NOT NULL,
        message     TEXT,
        lang        TEXT NOT NULL,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS campaign_requests (
        id          SERIAL PRIMARY KEY,
        email       TEXT NOT NULL UNIQUE,
        name        TEXT NOT NULL,
        kind        TEXT NOT NULL,
        title       TEXT NOT NULL,
        description TEXT NOT NULL,
        url         TEXT NOT NULL,
        image_url   TEXT,
        theme       TEXT,
        lang        TEXT NOT NULL,
        status      TEXT NOT NULL DEFAULT 'pending',
        campaign_id INTEGER,
        notified_at TIMESTAMPTZ,
        decided_at  TIMESTAMPTZ,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS watch_sessions (
        id            TEXT PRIMARY KEY,
        code          TEXT NOT NULL,
        campaign_id   INTEGER NOT NULL,
        visitor       TEXT NOT NULL,
        ip_hash       TEXT NOT NULL,
        started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_beat_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_position REAL,
        watched       REAL NOT NULL DEFAULT 0,
        qualified_at  TIMESTAMPTZ,
        flag          TEXT
      );
      CREATE INDEX IF NOT EXISTS watch_sessions_campaign_idx ON watch_sessions (campaign_id, visitor);
      ALTER TABLE IF EXISTS promo_requests ADD COLUMN IF NOT EXISTS decided_via TEXT;
      ALTER TABLE IF EXISTS promo_requests ADD COLUMN IF NOT EXISTS sender_told_at TIMESTAMPTZ;
      -- Server admins signed in with Discord (dashboard). The cookie holds only the random id.
      CREATE TABLE IF NOT EXISTS web_sessions (
        id           TEXT PRIMARY KEY,
        user_id      TEXT NOT NULL,
        username     TEXT NOT NULL,
        avatar       TEXT,
        access_token TEXT NOT NULL,
        guilds       JSONB NOT NULL DEFAULT '[]',
        guilds_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires_at   TIMESTAMPTZ NOT NULL,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
      );`
    )
    .then(() => undefined)
    .catch((err) => {
      globalForDb.ready = undefined;
      throw err;
    });
  await globalForDb.ready;
  return pool;
}
