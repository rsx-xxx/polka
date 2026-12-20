import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, games, users } from "@/db/schema";

function formatIcsDate(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function escapeIcs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

export async function GET(req: Request) {
  const { searchParams, origin } = new URL(req.url);
  const username = (searchParams.get("u") || "").trim().toLowerCase();
  const owner = username
    ? db.select().from(users).where(eq(users.username, username)).get()
    : db.select().from(users).limit(1).get();

  if (!owner) {
    return new NextResponse("User not found", { status: 404 });
  }

  const rows = db
    .select()
    .from(events)
    .where(eq(events.ownerId, owner.id))
    .orderBy(desc(events.scheduledAt))
    .all();

  const gameMap = new Map(
    db
      .select({ id: games.id, titleEn: games.titleEn, titleRu: games.titleRu })
      .from(games)
      .where(eq(games.ownerId, owner.id))
      .all()
      .map((g) => [g.id, g])
  );

  const appOrigin = process.env.NEXT_PUBLIC_APP_URL || origin;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Polka//Game Nights//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:Polka Game Nights (@${owner.username})`,
  ];

  for (const ev of rows) {
    const start = new Date(ev.scheduledAt);
    const end = ev.endsAt
      ? new Date(ev.endsAt)
      : new Date(start.getTime() + (ev.maxDurationMin || 180) * 60 * 1000);
    const g = ev.gameId ? gameMap.get(ev.gameId) : null;
    const descParts = [
      g ? `Game: ${g.titleRu || g.titleEn}` : null,
      ev.notes || null,
      `RSVP & Vote: ${appOrigin}/night/${ev.slug}`,
    ].filter(Boolean);

    lines.push(
      "BEGIN:VEVENT",
      `UID:polka-night-${ev.id}@polka`,
      `DTSTAMP:${formatIcsDate(new Date())}`,
      `DTSTART:${formatIcsDate(start)}`,
      `DTEND:${formatIcsDate(end)}`,
      `SUMMARY:${escapeIcs(ev.title)}`,
      `DESCRIPTION:${escapeIcs(descParts.join("\n"))}`,
      `URL:${appOrigin}/night/${ev.slug}`,
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");

  return new NextResponse(lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="polka-${owner.username}.ics"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
