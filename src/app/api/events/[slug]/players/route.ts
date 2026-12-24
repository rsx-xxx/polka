import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import {
  candidateSeat,
  getTables,
  listCandidates,
  namedSeat,
  seatPlayers,
  telegramPickerUrl,
  unseatPlayer,
} from "@/lib/night-players";
import { syncTelegramCardMessage } from "@/lib/telegram";

type Context = { params: Promise<{ slug: string }> };

const addSchema = z
  .object({
    key: z.string().max(40).optional(),
    name: z.string().trim().min(1).max(40).optional(),
  })
  .refine((b) => b.key || b.name);

/** Only the host manages the table and sees the list of people to pick from. */
async function loadHostEvent(context: Context) {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const { slug } = await context.params;
  const event = db
    .select()
    .from(events)
    .where(and(eq(events.slug, slug), eq(events.ownerId, user.id)))
    .get();
  if (!event) {
    return { error: NextResponse.json({ error: "Game night not found" }, { status: 404 }) };
  }
  return { user, event };
}

function tableResponse(ownerId: number, eventId: number, slug: string) {
  return NextResponse.json(
    {
      rsvps: getTables([eventId]).get(eventId)!.rsvps,
      candidates: listCandidates(ownerId),
      telegramUrl: telegramPickerUrl(slug),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

function syncCard(eventId: number) {
  const fresh = db.select().from(events).where(eq(events.id, eventId)).get();
  if (fresh) syncTelegramCardMessage(fresh).catch(() => {});
}

export async function GET(_req: Request, context: Context) {
  const { user, event, error } = await loadHostEvent(context);
  if (error) return error;
  return tableResponse(user.id, event.id, event.slug);
}

export async function POST(req: Request, context: Context) {
  const { user, event, error } = await loadHostEvent(context);
  if (error) return error;
  const body = addSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Choose a player" }, { status: 400 });

  const seat = body.data.key ? candidateSeat(user.id, body.data.key) : namedSeat(body.data.name!);
  if (!seat) return NextResponse.json({ error: "Player not found" }, { status: 404 });
  if (seatPlayers(event, [seat]).length > 0) syncCard(event.id);
  return tableResponse(user.id, event.id, event.slug);
}

export async function DELETE(req: Request, context: Context) {
  const { user, event, error } = await loadHostEvent(context);
  if (error) return error;
  const rsvpId = Number(new URL(req.url).searchParams.get("rsvpId"));
  if (!unseatPlayer(event, rsvpId)) {
    return NextResponse.json({ error: "Player not found" }, { status: 404 });
  }
  syncCard(event.id);
  return tableResponse(user.id, event.id, event.slug);
}
