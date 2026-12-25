import {
  sqliteTable,
  integer,
  text,
  real,
  uniqueIndex,
  AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash"),
  bioEn: text("bio_en").default("сыс"),
  bioRu: text("bio_ru"),
  avatarColor: text("avatar_color").notNull().default("#E5A94C"),
  avatarUrl: text("avatar_url"),
  telegramId: text("telegram_id"),
  bggUsername: text("bgg_username"),
  googleId: text("google_id"),
  googleEmail: text("google_email"),
  googleAccessToken: text("google_access_token"),
  googleRefreshToken: text("google_refresh_token"),
  googleTokenExpiresAt: integer("google_token_expires_at", { mode: "timestamp_ms" }),
  notifyTelegramComments: integer("notify_telegram_comments", { mode: "boolean" })
    .notNull()
    .default(false),
  hideOtherComments: integer("hide_other_comments", { mode: "boolean" })
    .notNull()
    .default(false),
  isPublic: integer("is_public", { mode: "boolean" }).notNull().default(false),
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const passkeys = sqliteTable("passkeys", {
  id: text("id").primaryKey(), // base64url credentialID
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  publicKey: text("public_key").notNull(), // base64url Uint8Array
  counter: integer("counter").notNull().default(0),
  transports: text("transports", { mode: "json" }).$type<string[]>().default([]),
  deviceName: text("device_name").notNull().default("Passkey"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const authChallenges = sqliteTable("auth_challenges", {
  id: text("id").primaryKey(),
  challenge: text("challenge").notNull(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose").$type<"register" | "authenticate">().notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(), // SHA-256 hex of opaque session token
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const invites = sqliteTable("invites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  createdById: integer("created_by_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  note: text("note"),
  maxUses: integer("max_uses").notNull().default(5),
  usesCount: integer("uses_count").notNull().default(0),
  revoked: integer("revoked", { mode: "boolean" }).notNull().default(false),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const friendships = sqliteTable(
  "friendships",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    requesterId: integer("requester_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    addresseeId: integer("addressee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").$type<"pending" | "accepted">().notNull().default("pending"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [uniqueIndex("friendships_pair_idx").on(table.requesterId, table.addresseeId)]
);

export const mobileConnectTokens = sqliteTable("mobile_connect_tokens", {
  token: text("token").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const recoveryCodes = sqliteTable("recovery_codes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const recoveryLinks = sqliteTable("recovery_links", {
  token: text("token").primaryKey(), // SHA-256 hex of opaque recovery token
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdById: integer("created_by_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const games = sqliteTable(
  "games",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerId: integer("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bggId: integer("bgg_id"),
    teseraId: integer("tesera_id"),
    teseraAlias: text("tesera_alias"),
    slug: text("slug").notNull(),
    titleEn: text("title_en").notNull(),
    titleRu: text("title_ru"),
    taglineEn: text("tagline_en"),
    taglineRu: text("tagline_ru"),
    descEn: text("desc_en"),
    descRu: text("desc_ru"),
    coverUrl: text("cover_url"),
    galleryUrls: text("gallery_urls", { mode: "json" }).$type<string[]>().notNull().default([]),
    /** Set once the gallery was filled or edited, so an emptied gallery is never auto-filled again. */
    galleryInitialized: integer("gallery_initialized", { mode: "boolean" }).notNull().default(false),
    yearPublished: integer("year_published"),
    minPlayers: integer("min_players").notNull().default(1),
    maxPlayers: integer("max_players").notNull().default(4),
    bestPlayers: text("best_players", { mode: "json" }).$type<number[]>().notNull().default([]),
    recommendedPlayers: text("recommended_players", { mode: "json" })
      .$type<number[]>()
      .notNull()
      .default([]),
    minPlayTime: integer("min_play_time").notNull().default(30),
    maxPlayTime: integer("max_play_time").notNull().default(60),
    playTimeMin: integer("play_time_min").notNull().default(60),
    weight: real("weight").notNull().default(0),
    bggRating: real("bgg_rating"),
    mechanics: text("mechanics", { mode: "json" }).$type<string[]>().notNull().default([]),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default([]),
    isExpansion: integer("is_expansion", { mode: "boolean" }).notNull().default(false),
    isOwned: integer("is_owned", { mode: "boolean" }).notNull().default(true),
    isWishlisted: integer("is_wishlisted", { mode: "boolean" }).notNull().default(false),
    parentGameId: integer("parent_game_id").references((): AnySQLiteColumn => games.id, {
      onDelete: "cascade",
    }),
    scoreTemplateKey: text("score_template_key"),
    telegramUrl: text("telegram_url"),
    externalLinks: text("external_links", { mode: "json" })
      .$type<Array<{ label: string; url: string }>>()
      .notNull()
      .default([]),
    sleeves: text("sleeves", { mode: "json" })
      .$type<Array<{ widthMm: number; heightMm: number; count: number; note?: string | null }>>()
      .notNull()
      .default([]),
    hostNotesEn: text("host_notes_en"),
    hostNotesRu: text("host_notes_ru"),
    playCount: integer("play_count").notNull().default(0),
    rulesScannedAt: integer("rules_scanned_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [uniqueIndex("games_owner_slug_idx").on(table.ownerId, table.slug)]
);

export const rulebooks = sqliteTable("rulebooks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  gameId: integer("game_id")
    .notNull()
    .references(() => games.id, { onDelete: "cascade" }),
  language: text("language").$type<"en" | "ru">().notNull(),
  category: text("category").$type<"base" | "expansion" | "cheatsheet">().notNull().default("base"),
  title: text("title").notNull(),
  urlOrPath: text("url_or_path"),
  type: text("type").$type<"pdf" | "markdown">().notNull().default("pdf"),
  content: text("content"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const gameLikes = sqliteTable(
  "game_likes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    gameId: integer("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [uniqueIndex("game_likes_game_user_idx").on(table.gameId, table.userId)]
);

export const comments = sqliteTable("comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  targetType: text("target_type").$type<"game" | "event">().notNull(),
  targetId: integer("target_id").notNull(),
  authorId: integer("author_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  replyToCommentId: integer("reply_to_comment_id"),
  body: text("body").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const players = sqliteTable("players", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerId: integer("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  avatarColor: text("avatar_color").notNull().default("#E5A94C"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const plays = sqliteTable("plays", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerId: integer("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  gameId: integer("game_id")
    .notNull()
    .references(() => games.id, { onDelete: "cascade" }),
  playedAt: integer("played_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  durationMin: integer("duration_min"),
  expansionsUsed: text("expansions_used", { mode: "json" }).$type<string[]>().notNull().default([]),
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const playResults = sqliteTable("play_results", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  playId: integer("play_id")
    .notNull()
    .references(() => plays.id, { onDelete: "cascade" }),
  playerId: integer("player_id")
    .notNull()
    .references(() => players.id, { onDelete: "cascade" }),
  score: real("score").notNull().default(0),
  isWinner: integer("is_winner", { mode: "boolean" }).notNull().default(false),
  roleOrFaction: text("role_or_faction"),
  scoreBreakdown: text("score_breakdown", { mode: "json" })
    .$type<Record<string, number | string | boolean>>()
    .default({}),
});

export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerId: integer("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  gameId: integer("game_id").references(() => games.id, { onDelete: "set null" }),
  gameIds: text("game_ids", { mode: "json" }).$type<number[]>().notNull().default([]),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  scheduledAt: integer("scheduled_at", { mode: "timestamp_ms" }).notNull(),
  endsAt: integer("ends_at", { mode: "timestamp_ms" }),
  location: text("location"),
  targetPlayers: integer("target_players").notNull().default(4),
  invitedPlayers: text("invited_players", { mode: "json" }).$type<string[]>().notNull().default([]),
  maxDurationMin: integer("max_duration_min"),
  notes: text("notes"),
  status: text("status").$type<"open" | "locked">().notNull().default("open"),
  googleEventId: text("google_event_id"),
  telegramPollUrl: text("telegram_poll_url"),
  telegramPollId: text("telegram_poll_id"),
  telegramChatId: text("telegram_chat_id"),
  telegramThreadId: integer("telegram_thread_id"),
  telegramMessageId: integer("telegram_message_id"),
  // Legacy polls whose status lives on the poll's own buttons; new polls have a message above
  telegramCardOnPoll: integer("telegram_card_on_poll", { mode: "boolean" }).notNull().default(false),
  telegramAdminDmMessageId: integer("telegram_admin_dm_message_id"),
  telegramAdminPicks: text("telegram_admin_picks", { mode: "json" }).$type<{
    range: "a" | "s" | "m" | "l";
    page: number;
    ids: number[];
  }>(),
  telegramGamePollId: text("telegram_game_poll_id"),
  // Game ids in the order of the game poll's options
  telegramGamePollGameIds: text("telegram_game_poll_game_ids", { mode: "json" })
    .$type<number[]>()
    .notNull()
    .default([]),
  telegramPollOptions: text("telegram_poll_options", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  telegramAnswers: text("telegram_answers", { mode: "json" })
    .$type<Record<string, { username: string; optionIds: number[] }>>()
    .notNull()
    .default({}),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const eventRsvps = sqliteTable(
  "event_rsvps",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    guestName: text("guest_name").notNull(),
    guestToken: text("guest_token").notNull(),
    status: text("status").$type<"going" | "maybe">().notNull().default("going"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [uniqueIndex("event_rsvps_event_token_idx").on(table.eventId, table.guestToken)]
);

export const eventVotes = sqliteTable(
  "event_votes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    gameId: integer("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    guestName: text("guest_name").notNull(),
    guestToken: text("guest_token").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    uniqueIndex("event_votes_unique_idx").on(table.eventId, table.gameId, table.guestToken),
  ]
);

/** People a host picked in Telegram's contact picker. Private to that host. */
export const telegramContacts = sqliteTable(
  "telegram_contacts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerId: integer("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    telegramId: text("telegram_id").notNull(),
    name: text("name").notNull(),
    username: text("username"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [uniqueIndex("telegram_contacts_owner_idx").on(table.ownerId, table.telegramId)]
);

export type User = typeof users.$inferSelect;
export type Game = typeof games.$inferSelect;
export type Rulebook = typeof rulebooks.$inferSelect;
export type Player = typeof players.$inferSelect;
export type Play = typeof plays.$inferSelect;
export type PlayResult = typeof playResults.$inferSelect;
export type GameNightEvent = typeof events.$inferSelect;
