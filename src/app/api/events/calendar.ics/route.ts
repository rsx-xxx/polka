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
  const slug = (searchParams.get("slug") || "").trim();
  const username = (searchParams.get("u") || "").trim().toLowerCase();

  let rows: Array<typeof events.$inferSelect> = [];
  let calName = "Polka Game Nights";
  let filename = "polka-nights.ics";

  if (slug) {
    const single = db.select().from(events).where(eq(events.slug, slug)).get();
    if (!single) return new NextResponse("Event not found", { status: 404 });
    rows = [single];
    calName = single.title;
    filename = `${single.slug}.ics`;
  } else {
    const owner = username
      ? db.select().from(users).where(eq(users.username, username)).get()
      : db.select().from(users).limit(1).get();
    if (!owner) {
      return new NextResponse("User not found", { status: 404 });
    }
    rows = db
      .select()
      .from(events)
      .where(eq(events.ownerId, owner.id))
      .orderBy(desc(events.scheduledAt))
      .all();
    calName = `Polka Game Nights (@${owner.username})`;
    filename = `polka-${owner.username}.ics`;
  }

  const ownerIds = Array.from(new Set(rows.map((r) => r.ownerId)));
  const gameMap = new Map(
    ownerIds.length > 0
      ? db
          .select({ id: games.id, titleEn: games.titleEn, titleRu: games.titleRu })
          .from(games)
          .all()
          .map((g) => [g.id, g])
      : []
  );

  const appOrigin = process.env.NEXT_PUBLIC_APP_URL || origin;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Polka//Game Nights//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcs(calName)}`,
  ];

  for (const ev of rows) {
    const start = new Date(ev.scheduledAt);
    const end = ev.endsAt
      ? new Date(ev.endsAt)
      : new Date(start.getTime() + (ev.maxDurationMin || 180) * 60 * 1000);
    const g = ev.gameId ? gameMap.get(ev.gameId) : null;
    const descParts = [
      g ? `Game: ${g.titleEn || g.titleRu}` : null,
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
      ...(ev.location ? [`LOCATION:${escapeIcs(ev.location)}`] : []),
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
      "Content-Disposition": `${slug ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
