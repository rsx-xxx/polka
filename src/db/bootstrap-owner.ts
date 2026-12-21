import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createSqliteDb } from "./index";
import { users } from "./schema";
import { hashPassword } from "../lib/password";

async function main() {
  const username = (process.env.PRIMARY_USERNAME || "rsx").trim().toLowerCase();
  const displayName = process.env.PRIMARY_DISPLAY_NAME || username.toUpperCase();
  const credsFile = process.env.CREDENTIALS_OUT || "/srv/polka/state/credentials.txt";

  const db = createSqliteDb();
  const anyUser = db.select({ id: users.id }).from(users).limit(1).get();
  if (anyUser) {
    console.log("Users already initialized; skipping bootstrap owner.");
    return;
  }
  const existing = db.select().from(users).where(eq(users.username, username)).get();
  if (existing) {
    console.log(`Owner @${username} already initialized.`);
    return;
  }

  const initialPassphrase = crypto.randomBytes(18).toString("base64url");
  const passwordHash = await hashPassword(initialPassphrase);

  db.insert(users)
    .values({
      username,
      displayName,
      passwordHash,
      bioEn: "Board game shelf, bilingual rules & game night logs.",
      bioRu: "Личная полка настолок, правила EN/RU и журнал партий.",
      avatarColor: "#E5A94C",
      isAdmin: true,
    })
    .run();

  fs.mkdirSync(path.dirname(credsFile), { recursive: true, mode: 0o700 });
  const payload = [
    `url=https://polka.example.com/login`,
    `username=${username}`,
    `passphrase=${initialPassphrase}`,
    "",
  ].join("\n");
  fs.writeFileSync(credsFile, payload, { mode: 0o600 });
  console.log(`Initialized owner @${username} (credentials written with 0600 permissions).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
