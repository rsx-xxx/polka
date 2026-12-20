import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getPublicOrigin, syncEventToGoogleCalendar } from "@/lib/google-calendar";

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const sessionUser = await getCurrentUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await context.params;
  const ev = db
    .select()
    .from(events)
    .where(and(eq(events.slug, slug), eq(events.ownerId, sessionUser.id)))
    .get();
  if (!ev) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const fullUser = db.select().from(users).where(eq(users.id, sessionUser.id)).get();
  if (!fullUser || !fullUser.googleEmail) {
    return NextResponse.json(
      { error: "Connect Google Calendar in Settings first" },
      { status: 400 }
    );
  }

  const result = await syncEventToGoogleCalendar(fullUser, ev, getPublicOrigin(req));
  if (!result.ok) {
    return NextResponse.json({ error: result.error || "Sync failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true, googleEventId: result.googleEventId });
}
