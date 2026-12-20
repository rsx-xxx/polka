#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Database = require("/srv/polka/app/node_modules/better-sqlite3");

const dbPath = process.env.DATABASE_URL || "/srv/polka/data/polka.db";
const username = (process.env.PRIMARY_USERNAME || "rsx").trim().toLowerCase();
const displayName = process.env.PRIMARY_DISPLAY_NAME || "RSX";
const credsFile = process.env.CREDENTIALS_OUT || "/srv/polka/state/credentials.txt";

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

sqlite.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT,
  bio_en TEXT,
  bio_ru TEXT,
  avatar_color TEXT NOT NULL DEFAULT '#E5A94C',
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
`);

const existing = sqlite.prepare("SELECT id FROM users WHERE username = ?").get(username);
if (existing) {
  console.log(`Owner @${username} already exists (id=${existing.id}).`);
  process.exit(0);
}

const initialPassphrase = crypto.randomBytes(18).toString("base64url");
const salt = crypto.randomBytes(16);
const derived = crypto.scryptSync(initialPassphrase.normalize("NFKC"), salt, 64, {
  N: 16384,
  r: 8,
  p: 1,
  maxmem: 32 * 1024 * 1024,
});
const passwordHash = `scrypt$${salt.toString("base64url")}$${derived.toString("base64url")}`;

sqlite
  .prepare(
    `INSERT INTO users (username, display_name, password_hash, bio_en, bio_ru, avatar_color, is_admin)
     VALUES (?, ?, ?, ?, ?, '#E5A94C', 1)`
  )
  .run(
    username,
    displayName,
    passwordHash,
    "Board game shelf, bilingual rules & game night logs.",
    "Личная полка настолок, правила EN/RU и журнал партий."
  );

fs.mkdirSync(path.dirname(credsFile), { recursive: true, mode: 0o700 });
fs.writeFileSync(
  credsFile,
  `url=https://wiki.deltaclans.win/login\nusername=${username}\npassphrase=${initialPassphrase}\n`,
  { mode: 0o600 }
);
console.log(`Initialized owner @${username} cleanly.`);
