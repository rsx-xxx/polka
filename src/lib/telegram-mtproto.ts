import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function rulebookFilesDir(): string {
  const uploadsRoot = /*turbopackIgnore: true*/ process.env.UPLOADS_DIR || "./data/uploads";
  return path.resolve(/*turbopackIgnore: true*/ uploadsRoot);
}

/**
 * Optional MTProto PDF downloader for public Telegram channel posts (e.g. t.me/RussianPoliticum/107).
 * Activates only when TELEGRAM_API_ID, TELEGRAM_API_HASH, and TELEGRAM_SESSION_STRING are set
 * in the server environment AND python3 + telethon are installed.
 * Otherwise returns null so the caller falls back cleanly to the 1-tap DM forward flow.
 */
export async function tryDownloadTelegramPostPdfViaMtproto(
  channel: string,
  postId: number
): Promise<{ localUrl: string; fileName: string } | null> {
  const apiId = (process.env.TELEGRAM_API_ID || process.env.TELEGRAM_APP_ID)?.trim();
  const apiHash = process.env.TELEGRAM_API_HASH?.trim();
  const sessionString = process.env.TELEGRAM_SESSION_STRING?.trim();
  if (!apiId || !apiHash || !sessionString) {
    return null;
  }

  if (!/^[a-zA-Z0-9_]{3,64}$/.test(channel) || !Number.isInteger(postId) || postId <= 0) {
    return null;
  }

  const dir = rulebookFilesDir();
  fs.mkdirSync(dir, { recursive: true });
  const outName = `tg-${channel.toLowerCase()}-${postId}-${crypto.randomBytes(4).toString("hex")}.pdf`;
  const outPath = path.join(dir, outName);

  const pyScript = `
import asyncio, os, sys
from telethon import TelegramClient
from telethon.sessions import StringSession

async def main():
    api_id = int(os.environ["TELEGRAM_API_ID"])
    api_hash = os.environ["TELEGRAM_API_HASH"]
    session = os.environ["TELEGRAM_SESSION_STRING"]
    channel = sys.argv[1]
    post_id = int(sys.argv[2])
    out_path = sys.argv[3]
    async with TelegramClient(StringSession(session), api_id, api_hash) as client:
        msg = await client.get_messages(channel, ids=post_id)
        if not msg or not msg.document:
            sys.exit(2)
        mime = (msg.document.mime_type or "").lower()
        fname = ""
        for attr in (msg.document.attributes or []):
            if hasattr(attr, "file_name") and attr.file_name:
                fname = attr.file_name
                break
        if "pdf" not in mime and not fname.lower().endswith(".pdf"):
            sys.exit(3)
        if msg.document.size and msg.document.size > 30 * 1024 * 1024:
            sys.exit(4)
        await client.download_media(msg, file=out_path)
        print(fname or "rulebook.pdf")

asyncio.run(main())
`.trim();

  try {
    const { stdout } = await execFileAsync(
      "python3",
      ["-c", pyScript, channel, String(postId), outPath],
      {
        timeout: 25_000,
        env: {
          ...process.env,
          TELEGRAM_API_ID: apiId,
          TELEGRAM_API_HASH: apiHash,
          TELEGRAM_SESSION_STRING: sessionString,
        },
      }
    );
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 100) {
      return null;
    }
    const fileName = stdout.trim() || `${channel}-${postId}.pdf`;
    return {
      localUrl: `/api/rulebooks/files/${outName}`,
      fileName,
    };
  } catch {
    try {
      if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
    } catch {
      // ignore cleanup errors
    }
    return null;
  }
}
