import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT,
  bio_en TEXT,
  bio_ru TEXT,
  avatar_color TEXT NOT NULL DEFAULT '#E5A94C',
  avatar_url TEXT,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS passkeys (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT DEFAULT '[]',
  device_name TEXT NOT NULL DEFAULT 'Passkey',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS auth_challenges (
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  created_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT,
  max_uses INTEGER NOT NULL DEFAULT 5,
  uses_count INTEGER NOT NULL DEFAULT 0,
  revoked INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bgg_id INTEGER,
  tesera_id INTEGER,
  tesera_alias TEXT,
  slug TEXT NOT NULL,
  title_en TEXT NOT NULL,
  title_ru TEXT,
  tagline_en TEXT,
  tagline_ru TEXT,
  desc_en TEXT,
  desc_ru TEXT,
  cover_url TEXT,
  gallery_urls TEXT NOT NULL DEFAULT '[]',
  year_published INTEGER,
  min_players INTEGER NOT NULL DEFAULT 1,
  max_players INTEGER NOT NULL DEFAULT 4,
  best_players TEXT NOT NULL DEFAULT '[]',
  recommended_players TEXT NOT NULL DEFAULT '[]',
  min_play_time INTEGER NOT NULL DEFAULT 30,
  max_play_time INTEGER NOT NULL DEFAULT 60,
  play_time_min INTEGER NOT NULL DEFAULT 60,
  weight REAL NOT NULL DEFAULT 0,
  bgg_rating REAL,
  mechanics TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  is_expansion INTEGER NOT NULL DEFAULT 0,
  is_owned INTEGER NOT NULL DEFAULT 1,
  parent_game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
  score_template_key TEXT,
  telegram_url TEXT,
  external_links TEXT NOT NULL DEFAULT '[]',
  sleeves TEXT NOT NULL DEFAULT '[]',
  host_notes_en TEXT,
  host_notes_ru TEXT,
  play_count INTEGER NOT NULL DEFAULT 0,
  rules_scanned_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS games_owner_slug_idx ON games(owner_id, slug);

CREATE TABLE IF NOT EXISTS rulebooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'base',
  title TEXT NOT NULL,
  url_or_path TEXT,
  type TEXT NOT NULL DEFAULT 'pdf',
  content TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#E5A94C',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS plays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  played_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  duration_min INTEGER,
  expansions_used TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS play_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  play_id INTEGER NOT NULL REFERENCES plays(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  score REAL NOT NULL DEFAULT 0,
  is_winner INTEGER NOT NULL DEFAULT 0,
  role_or_faction TEXT,
  score_breakdown TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER REFERENCES games(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  scheduled_at INTEGER NOT NULL,
  ends_at INTEGER,
  location TEXT,
  target_players INTEGER NOT NULL DEFAULT 4,
  invited_players TEXT NOT NULL DEFAULT '[]',
  max_duration_min INTEGER,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS event_rsvps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  guest_token TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'going',
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS event_rsvps_event_token_idx ON event_rsvps(event_id, guest_token);

CREATE TABLE IF NOT EXISTS event_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  guest_token TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS event_votes_unique_idx ON event_votes(event_id, game_id, guest_token);

CREATE TABLE IF NOT EXISTS game_likes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS game_likes_game_user_idx ON game_likes(game_id, user_id);

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reply_to_comment_id INTEGER,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS comments_target_idx ON comments(target_type, target_id);
`;

declare global {
  // eslint-disable-next-line no-var
  var __polkaDb: BetterSQLite3Database<typeof schema> | undefined;
}

export function createSqliteDb(dbPath?: string): BetterSQLite3Database<typeof schema> {
  const resolved = dbPath || process.env.DATABASE_URL || "./data/polka.db";
  if (resolved !== ":memory:") {
    const dir = path.dirname(path.resolve(/*turbopackIgnore: true*/ resolved));
    fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  }
  const sqlite = new Database(resolved);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.exec(BOOTSTRAP_SQL);
  // Idempotent column migrations for existing production SQLite files
  const userCols = (sqlite.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!userCols.includes("avatar_url")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT;");
  }
  if (!userCols.includes("telegram_id")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN telegram_id TEXT;");
  }
  if (!userCols.includes("bgg_username")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN bgg_username TEXT;");
  }
  if (!userCols.includes("google_id")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN google_id TEXT;");
  }
  if (!userCols.includes("google_email")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN google_email TEXT;");
  }
  if (!userCols.includes("google_access_token")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN google_access_token TEXT;");
  }
  if (!userCols.includes("google_refresh_token")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN google_refresh_token TEXT;");
  }
  if (!userCols.includes("google_token_expires_at")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN google_token_expires_at INTEGER;");
  }
  if (!userCols.includes("notify_telegram_comments")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN notify_telegram_comments INTEGER NOT NULL DEFAULT 0;");
  }
  if (!userCols.includes("hide_other_comments")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN hide_other_comments INTEGER NOT NULL DEFAULT 0;");
  }
  const commentCols = (sqlite.prepare("PRAGMA table_info(comments)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!commentCols.includes("reply_to_comment_id")) {
    sqlite.exec("ALTER TABLE comments ADD COLUMN reply_to_comment_id INTEGER;");
  }
  const gameCols = (sqlite.prepare("PRAGMA table_info(games)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!gameCols.includes("play_count")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN play_count INTEGER NOT NULL DEFAULT 0;");
  }
  if (!gameCols.includes("rules_scanned_at")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN rules_scanned_at INTEGER;");
  }
  if (!gameCols.includes("tags")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';");
  }
  if (!gameCols.includes("is_wishlisted")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN is_wishlisted INTEGER NOT NULL DEFAULT 0;");
    sqlite.exec("UPDATE games SET is_wishlisted = 1 WHERE is_owned = 0 AND is_expansion = 0;");
  }
  if (!gameCols.includes("telegram_url")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN telegram_url TEXT;");
  }
  if (!gameCols.includes("gallery_urls")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN gallery_urls TEXT NOT NULL DEFAULT '[]';");
  }
  if (!gameCols.includes("gallery_initialized")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN gallery_initialized INTEGER NOT NULL DEFAULT 0;");
    sqlite.exec("UPDATE games SET gallery_initialized = 1 WHERE gallery_urls != '[]';");
  }
  if (!gameCols.includes("external_links")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN external_links TEXT NOT NULL DEFAULT '[]';");
  }
  if (!gameCols.includes("sleeves")) {
    sqlite.exec("ALTER TABLE games ADD COLUMN sleeves TEXT NOT NULL DEFAULT '[]';");
  }
  const eventCols = (sqlite.prepare("PRAGMA table_info(events)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!eventCols.includes("game_id")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN game_id INTEGER;");
  }
  if (!eventCols.includes("game_ids")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN game_ids TEXT NOT NULL DEFAULT '[]';");
    sqlite.exec(
      "UPDATE events SET game_ids = '[' || game_id || ']' WHERE game_id IS NOT NULL AND game_ids = '[]';"
    );
  }
  if (!eventCols.includes("invited_players")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN invited_players TEXT NOT NULL DEFAULT '[]';");
  }
  if (!eventCols.includes("ends_at")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN ends_at INTEGER;");
  }
  if (!eventCols.includes("google_event_id")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN google_event_id TEXT;");
  }
  if (!eventCols.includes("telegram_poll_url")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_poll_url TEXT;");
  }
  if (!eventCols.includes("telegram_poll_id")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_poll_id TEXT;");
  }
  if (!eventCols.includes("telegram_chat_id")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_chat_id TEXT;");
  }
  if (!eventCols.includes("telegram_thread_id")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_thread_id INTEGER;");
  }
  if (!eventCols.includes("telegram_message_id")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_message_id INTEGER;");
  }
  if (!eventCols.includes("telegram_card_on_poll")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_card_on_poll INTEGER NOT NULL DEFAULT 0;");
  }
  if (!eventCols.includes("telegram_admin_dm_message_id")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_admin_dm_message_id INTEGER;");
  }
  if (!eventCols.includes("telegram_admin_picks")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_admin_picks TEXT;");
  }
  if (!eventCols.includes("telegram_game_poll_game_ids")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_game_poll_game_ids TEXT NOT NULL DEFAULT '[]';");
  }
  if (!eventCols.includes("telegram_game_poll_id")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_game_poll_id TEXT;");
  }
  if (!eventCols.includes("telegram_poll_options")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_poll_options TEXT NOT NULL DEFAULT '[]';");
  }
  if (!eventCols.includes("telegram_answers")) {
    sqlite.exec("ALTER TABLE events ADD COLUMN telegram_answers TEXT NOT NULL DEFAULT '{}';");
  }
  if (!userCols.includes("is_public")) {
    sqlite.exec("ALTER TABLE users ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0;");
  }
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS friendships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
      UNIQUE(requester_id, addressee_id)
    );
    CREATE TABLE IF NOT EXISTS telegram_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      telegram_id TEXT NOT NULL,
      name TEXT NOT NULL,
      username TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS telegram_contacts_owner_idx ON telegram_contacts(owner_id, telegram_id);
    CREATE TABLE IF NOT EXISTS mobile_connect_tokens (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
    );
    CREATE TABLE IF NOT EXISTS recovery_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
    );
    CREATE TABLE IF NOT EXISTS recovery_links (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
    );
  `);
  // Make all existing users friends with each other once on initial migration
  const friendshipCount = (
    sqlite.prepare("SELECT COUNT(*) as cnt FROM friendships").get() as { cnt: number }
  ).cnt;
  if (friendshipCount === 0) {
    const existingUsers = sqlite.prepare("SELECT id FROM users ORDER BY id ASC").all() as Array<{ id: number }>;
    if (existingUsers.length >= 2) {
      const insertStmt = sqlite.prepare(
        "INSERT OR IGNORE INTO friendships (requester_id, addressee_id, status) VALUES (?, ?, 'accepted')"
      );
      for (let i = 0; i < existingUsers.length; i++) {
        for (let j = i + 1; j < existingUsers.length; j++) {
          insertStmt.run(existingUsers[i].id, existingUsers[j].id);
        }
      }
    }
  }
  return drizzle(sqlite, { schema });
}

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (!globalThis.__polkaDb) {
    globalThis.__polkaDb = createSqliteDb();
  }
  return globalThis.__polkaDb;
}

export const db = new Proxy({} as BetterSQLite3Database<typeof schema>, {
  get(_target, prop) {
    const instance = getDb();
    const val = Reflect.get(instance, prop, instance);
    return typeof val === "function" ? val.bind(instance) : val;
  },
});
