import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { friendships } from "@/db/schema";

export type FriendshipStatus =
  | "self"
  | "friends"
  | "outgoing_pending"
  | "incoming_pending"
  | "none";

export function areFriends(userA: number, userB: number): boolean {
  if (userA === userB) return true;
  const row = db
    .select({ id: friendships.id })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(
          and(eq(friendships.requesterId, userA), eq(friendships.addresseeId, userB)),
          and(eq(friendships.requesterId, userB), eq(friendships.addresseeId, userA))
        )
      )
    )
    .get();
  return Boolean(row);
}

export function getFriendIds(userId: number): Set<number> {
  const rows = db
    .select({
      requesterId: friendships.requesterId,
      addresseeId: friendships.addresseeId,
    })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId))
      )
    )
    .all();

  const ids = new Set<number>();
  for (const r of rows) {
    ids.add(r.requesterId === userId ? r.addresseeId : r.requesterId);
  }
  return ids;
}

export function canViewShelf(
  owner: { id: number; isPublic: boolean },
  viewerId: number | null | undefined
): boolean {
  if (owner.isPublic) return true;
  if (!viewerId) return false;
  if (viewerId === owner.id) return true;
  return areFriends(owner.id, viewerId);
}

export function getFriendshipStatus(
  viewerId: number,
  targetId: number
): FriendshipStatus {
  if (viewerId === targetId) return "self";
  const rows = db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, viewerId), eq(friendships.addresseeId, targetId)),
        and(eq(friendships.requesterId, targetId), eq(friendships.addresseeId, viewerId))
      )
    )
    .all();

  for (const r of rows) {
    if (r.status === "accepted") return "friends";
  }
  for (const r of rows) {
    if (r.requesterId === viewerId) return "outgoing_pending";
    if (r.addresseeId === viewerId) return "incoming_pending";
  }
  return "none";
}
