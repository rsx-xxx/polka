import { eq } from "drizzle-orm";
import { db } from "@/db";
import { events, users, type GameNightEvent, type User } from "@/db/schema";

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getPublicOrigin(req: Request): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export function getGoogleRedirectUri(req: Request): string {
  return `${getPublicOrigin(req)}/api/auth/google/callback`;
}

export async function getValidGoogleAccessToken(user: User): Promise<string | null> {
  if (!user.googleAccessToken && !user.googleRefreshToken) return null;

  const now = Date.now();
  const expiresAt = user.googleTokenExpiresAt
    ? new Date(user.googleTokenExpiresAt).getTime()
    : 0;

  if (user.googleAccessToken && expiresAt > now + 60_000) {
    return user.googleAccessToken;
  }

  if (!user.googleRefreshToken || !isGoogleOAuthConfigured()) {
    return user.googleAccessToken || null;
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: user.googleRefreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) return null;

  const newExpiry = new Date(Date.now() + (data.expires_in || 3500) * 1000);
  db.update(users)
    .set({
      googleAccessToken: data.access_token,
      googleTokenExpiresAt: newExpiry,
    })
    .where(eq(users.id, user.id))
    .run();

  return data.access_token;
}

export async function syncEventToGoogleCalendar(
  user: User,
  ev: GameNightEvent,
  origin: string
): Promise<{ ok: boolean; googleEventId?: string; error?: string }> {
  const token = await getValidGoogleAccessToken(user);
  if (!token) {
    return { ok: false, error: "Google Calendar not connected" };
  }

  const start = new Date(ev.scheduledAt);
  const end = ev.endsAt
    ? new Date(ev.endsAt)
    : new Date(start.getTime() + (ev.maxDurationMin || 180) * 60_000);

  const eventUrl = `${origin}/night/${ev.slug}`;
  const descParts = [
    ev.notes ? ev.notes : null,
    Array.isArray(ev.invitedPlayers) && ev.invitedPlayers.length > 0
      ? `Players: ${ev.invitedPlayers.join(", ")}`
      : null,
    `Polka Game Night: ${eventUrl}`,
  ].filter(Boolean);

  const payload = {
    summary: ev.title,
    location: ev.location || undefined,
    description: descParts.join("\n"),
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
  };

  const baseUrl = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
  const isUpdate = Boolean(ev.googleEventId);
  const url = isUpdate ? `${baseUrl}/${encodeURIComponent(ev.googleEventId!)}` : baseUrl;

  const res = await fetch(url, {
    method: isUpdate ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return { ok: false, error: `Google Calendar API ${res.status}: ${errText.slice(0, 120)}` };
  }

  const created = (await res.json()) as { id?: string };
  if (created.id && created.id !== ev.googleEventId) {
    db.update(events)
      .set({ googleEventId: created.id })
      .where(eq(events.id, ev.id))
      .run();
  }

  return { ok: true, googleEventId: created.id || ev.googleEventId || undefined };
}
