import Link from "next/link";

/** A friend who has the game: avatar only on phones, avatar and username on wider screens. */
export function FriendChip({
  friend,
}: {
  friend: { username: string; displayName: string; avatarUrl: string | null; avatarColor: string };
}) {
  return (
    <Link
      href={`/u/${friend.username}`}
      onClick={(e) => e.stopPropagation()}
      title={`@${friend.username}`}
      aria-label={`@${friend.username}`}
      className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-bg text-[10px] text-fg-muted transition-colors hover:border-accent hover:text-fg sm:px-2 sm:py-0.5"
    >
      {friend.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={friend.avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover sm:h-4 sm:w-4" />
      ) : (
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-black/75 sm:h-4 sm:w-4 sm:text-[9px]"
          style={{ backgroundColor: friend.avatarColor }}
        >
          {(friend.displayName || friend.username).charAt(0).toUpperCase()}
        </span>
      )}
      <span className="hidden max-w-[110px] truncate sm:inline">@{friend.username}</span>
    </Link>
  );
}
