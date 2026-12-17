import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
try {
  new URL(process.env.DATABASE_URL);
} catch {
  throw new Error("DATABASE_URL is not a valid URL. To test on this computer, run `npm run local` instead: it sets up a local database for you.");
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
});

/**
 * Ad network tables, shared with the website (which reads campaign_links/campaigns
 * and writes clicks when someone follows a tracking link).
 */
export async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS guilds (
      guild_id        TEXT PRIMARY KEY,
      name            TEXT,
      channel_id      TEXT,
      frequency_hours INTEGER NOT NULL DEFAULT 24,
      theme           TEXT NOT NULL DEFAULT 'other',
      active          BOOLEAN NOT NULL DEFAULT false,
      member_count    INTEGER,
      last_post_at    TIMESTAMPTZ,
      joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      left_at         TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS campaigns (
      id           SERIAL PRIMARY KEY,
      title        TEXT NOT NULL,
      description  TEXT NOT NULL,
      url          TEXT NOT NULL,
      image_url    TEXT,
      author       TEXT,
      button_label TEXT,
      theme        TEXT,
      active       BOOLEAN NOT NULL DEFAULT true,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS campaign_links (
      code        TEXT PRIMARY KEY,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id),
      guild_id    TEXT NOT NULL,
      UNIQUE (campaign_id, guild_id)
    );
    CREATE TABLE IF NOT EXISTS posts (
      id           SERIAL PRIMARY KEY,
      campaign_id  INTEGER NOT NULL REFERENCES campaigns(id),
      guild_id     TEXT NOT NULL,
      channel_id   TEXT NOT NULL,
      message_id   TEXT NOT NULL,
      member_count INTEGER,
      posted_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS clicks (
      id         SERIAL PRIMARY KEY,
      code       TEXT NOT NULL REFERENCES campaign_links(code),
      visitor    TEXT NOT NULL,
      clicked_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    -- Free campaigns sent from the website, reviewed by the owner on Discord. Also created by the site.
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
    ALTER TABLE guilds ADD COLUMN IF NOT EXISTS lang TEXT NOT NULL DEFAULT 'fr';
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS max_posts INTEGER;
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS request_id INTEGER;
    -- Server running its own campaign with points: never shown on that server.
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS source_guild_id TEXT;
    -- YouTube campaigns: watched on the site (/<lang>/w/<code>), a view counts after min_watch_seconds.
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS video_id TEXT;
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS min_watch_seconds INTEGER;
    -- 'youtube' or 'twitch' (null on YouTube campaigns created before Twitch support).
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS platform TEXT;
    -- Secret part of the advertiser's private results page (<site>/<lang>/r/<token>). Random for every campaign, old ones included.
    ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS report_token TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '');
    CREATE UNIQUE INDEX IF NOT EXISTS campaigns_report_token_idx ON campaigns (report_token);
    -- Campaigns created before video support: detect their YouTube links once.
    UPDATE campaigns
       SET video_id = substring(url from '(?:youtube\\.com/(?:watch\\?(?:[^#]*&)?v=|shorts/|live/|embed/)|youtu\\.be/)([A-Za-z0-9_-]{11})'),
           min_watch_seconds = 30
     WHERE video_id IS NULL AND min_watch_seconds IS NULL
       AND url ~* '^https?://(www\\.|m\\.)?(youtube\\.com|youtu\\.be)/';
    -- One row per visit of the watch page; also created by the site.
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

    -- Polpi points: one row per movement, the balance is the sum.
    CREATE TABLE IF NOT EXISTS point_events (
      id         SERIAL PRIMARY KEY,
      guild_id   TEXT NOT NULL,
      delta      INTEGER NOT NULL,
      reason     TEXT NOT NULL,
      ref_id     INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS point_events_guild_idx ON point_events (guild_id, created_at);
    -- Campaigns a server pays with its points (/promouvoir), reviewed by the owner.
    CREATE TABLE IF NOT EXISTS promo_requests (
      id          SERIAL PRIMARY KEY,
      guild_id    TEXT NOT NULL,
      user_id     TEXT NOT NULL,
      title       TEXT NOT NULL,
      description TEXT NOT NULL,
      url         TEXT NOT NULL,
      image_url   TEXT,
      theme       TEXT,
      points      INTEGER NOT NULL,
      status      TEXT NOT NULL DEFAULT 'pending',
      campaign_id INTEGER,
      notified_at TIMESTAMPTZ,
      decided_at  TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    -- Ad control: with a review channel, a server only shows the campaigns its admins accepted.
    ALTER TABLE guilds ADD COLUMN IF NOT EXISTS review_channel_id TEXT;
    -- One decision per server and campaign (pending, approved, rejected); a rejected campaign is never shown there.
    CREATE TABLE IF NOT EXISTS guild_reviews (
      guild_id    TEXT NOT NULL,
      campaign_id INTEGER NOT NULL,
      status      TEXT NOT NULL DEFAULT 'pending',
      message_id  TEXT,
      decided_by  TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      decided_at  TIMESTAMPTZ,
      PRIMARY KEY (guild_id, campaign_id)
    );
    -- Last time the review message in Discord was updated (decisions can also come from the website's dashboard).
    ALTER TABLE guild_reviews ADD COLUMN IF NOT EXISTS synced_at TIMESTAMPTZ;
    -- Audience points: each click and qualified view is credited once (rewarded_at), detail = "visitors/views".
    ALTER TABLE clicks ADD COLUMN IF NOT EXISTS rewarded_at TIMESTAMPTZ;
    ALTER TABLE watch_sessions ADD COLUMN IF NOT EXISTS rewarded_at TIMESTAMPTZ;
    ALTER TABLE point_events ADD COLUMN IF NOT EXISTS detail TEXT;
    CREATE INDEX IF NOT EXISTS clicks_unrewarded_idx ON clicks (id) WHERE rewarded_at IS NULL;
    -- /promouvoir requests decided in the website's admin space: the bot tells the sender (sender_told_at).
    ALTER TABLE promo_requests ADD COLUMN IF NOT EXISTS decided_via TEXT;
    ALTER TABLE promo_requests ADD COLUMN IF NOT EXISTS sender_told_at TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS posts_guild_idx ON posts (guild_id, campaign_id);
    CREATE INDEX IF NOT EXISTS clicks_code_idx ON clicks (code);
  `);
}
