import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { isSafeTelegramPhotoUrl } from "@/lib/telegram";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const gameId = Number(id);
  if (!Number.isInteger(gameId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const game = db.select().from(games).where(eq(games.id, gameId)).get();
  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  if (game.galleryInitialized || game.galleryUrls.length > 0) {
    return NextResponse.json({ galleryUrls: game.galleryUrls });
  }

  const found: string[] = [];
  const seen = new Set<string>(game.coverUrl ? [game.coverUrl] : []);
  const pushUrl = (u?: string | null) => {
    if (!u || seen.has(u)) return;
    if (!/^https:\/\//i.test(u)) return;
    seen.add(u);
    found.push(u);
  };

  // 1. Tesera public gallery photos
  if (game.teseraAlias) {
    try {
      const res = await fetch(
        `https://api.tesera.ru/games/${encodeURIComponent(game.teseraAlias)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          photos?: Array<{ photoUrl?: string }>;
        };
        for (const p of data.photos || []) {
          if (found.length >= 8) break;
          pushUrl(p.photoUrl);
        }
      }
    } catch {
      // Non-fatal
    }
  }

  // 2. BGG Geekdo public gallery images (table setup / components)
  if (game.bggId && found.length < 6) {
    try {
      const res = await fetch(
        `https://api.geekdo.com/api/images?objectid=${game.bggId}&objecttype=thing&gallery=game&nosession=1&pageid=1&showcount=6&size=original&sort=hot`,
        {
          headers: { "User-Agent": `Polka/1.0 (+${process.env.NEXT_PUBLIC_APP_URL || "https://github.com/rsx-xxx/polka"})` },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          images?: Array<{ imageurl_lg?: string; imageurl?: string }>;
        };
        for (const img of data.images || []) {
          if (found.length >= 8) break;
          pushUrl(img.imageurl_lg || img.imageurl);
        }
      }
    } catch {
      // Non-fatal
    }
  }

  // 3. Linked Telegram channel photos
  if (game.telegramUrl && found.length < 6) {
    try {
      const m = game.telegramUrl.match(/t\.me\/(?:s\/)?([a-z0-9_]{3,64})/i);
      if (m?.[1]) {
        const res = await fetch(`https://t.me/s/${m[1]}`, {
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const html = await res.text();
          const re = /https:\/\/[a-z0-9.-]*(?:telesco\.pe|cdn-telegram\.org)\/file\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)/gi;
          let match: RegExpExecArray | null;
          while ((match = re.exec(html)) !== null && found.length < 8) {
            const safe = isSafeTelegramPhotoUrl(match[0]);
            if (safe) pushUrl(safe);
          }
        }
      }
    } catch {
      // Non-fatal
    }
  }

  if (found.length > 0) {
    // The owner may have edited the gallery while the sources were loading
    const fresh = db.select().from(games).where(eq(games.id, gameId)).get();
    if (!fresh || fresh.galleryInitialized) {
      return NextResponse.json({ galleryUrls: fresh?.galleryUrls ?? [] });
    }
    db.update(games)
      .set({ galleryUrls: found, galleryInitialized: true })
      .where(eq(games.id, gameId))
      .run();
  }

  return NextResponse.json({ galleryUrls: found });
}
