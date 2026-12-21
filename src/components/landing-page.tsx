import Link from "next/link";
import {
  BookOpen,
  CalendarDays,
  Download,
  Layers,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";

const LATEST_RELEASE_URL = "https://github.com/rsx-xxx/polka/releases/latest";
const LATEST_RELEASE_QR =
  "https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=" +
  encodeURIComponent(LATEST_RELEASE_URL);

export interface PublicShelfPreview {
  id: number;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarUrl: string | null;
  gameCount: number;
}

export function LandingPage({ shelves }: { shelves: PublicShelfPreview[] }) {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-12 sm:py-16 space-y-16">
      {/* Hero */}
      <section className="text-center space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface px-3.5 py-1 text-xs font-medium text-fg-muted">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span>Board game library · Rules · Sleeves · Game nights</span>
        </div>

        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-fg">
          Your tabletop shelf,{" "}
          <span className="text-accent">beautifully organized</span>
        </h1>

        <p className="mx-auto max-w-2xl text-base sm:text-lg text-fg-muted leading-relaxed">
          Catalog your board games and expansions from BGG or Tesera, read PDF
          rulebooks with search and spread-splitting, track card sleeves, and
          plan game nights with friends.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:opacity-90 transition-opacity"
          >
            Sign in / Create your shelf
          </Link>
          <a
            href={LATEST_RELEASE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-border-strong bg-surface px-5 py-2.5 text-sm font-medium text-fg hover:border-accent hover:text-accent transition-colors"
          >
            <Download className="h-4 w-4 text-accent" />
            <span>Android APK</span>
          </a>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FeatureCard
          icon={<Layers className="h-5 w-5 text-accent" />}
          title="Smart Shelf & Expansions"
          description="Import games in one click, group expansions under base games, and automatically calculate combined player counts and card sleeves."
        />
        <FeatureCard
          icon={<BookOpen className="h-5 w-5 text-accent" />}
          title="Built-in Rulebook Reader"
          description="Read PDF & Markdown rules right in the app with highlighted text search, on-device OCR, auto-detected topics, and 2-in-1 spread splitting."
        />
        <FeatureCard
          icon={<CalendarDays className="h-5 w-5 text-accent" />}
          title="Game Nights & Voting"
          description="Schedule tabletop sessions, share an invite link, collect RSVPs, and let guests vote on which games hit the table."
        />
        <FeatureCard
          icon={<Users className="h-5 w-5 text-accent" />}
          title="Friends & Wishlists"
          description="Browse friends' shelves, see who owns or wishlists a game, leave comments, and get Telegram notifications."
        />
      </section>

      {/* Android Promo with QR */}
      <section className="rounded-2xl border border-border bg-surface p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="space-y-3 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
            <Smartphone className="h-4 w-4" />
            <span>Polka for Android</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-fg">
            Take your shelf & rulebooks to the table
          </h2>
          <p className="max-w-md text-sm text-fg-muted">
            Native Jetpack Compose app with offline-cached PDF rulebooks,
            highlighted search, passkey login, and automatic release updates.
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1">
            <a
              href={LATEST_RELEASE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-fg hover:opacity-90 transition-opacity"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download latest release</span>
            </a>
            <a
              href="https://github.com/rsx-xxx/polka"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-fg-subtle hover:text-accent transition-colors"
            >
              View on GitHub →
            </a>
          </div>
        </div>
        <div className="flex flex-col items-center gap-2 shrink-0">
          <div className="rounded-xl border border-border-strong bg-white p-2.5 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={LATEST_RELEASE_QR}
              alt="QR code to download Polka Android APK"
              width={140}
              height={140}
              className="h-32 w-32 sm:h-36 sm:w-36"
            />
          </div>
          <span className="font-mono text-[11px] text-fg-subtle">
            Scan for latest APK
          </span>
        </div>
      </section>

      {/* Public Shelves Directory */}
      {shelves.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-fg">Public shelves</h2>
            <span className="font-mono text-xs text-fg-subtle">
              {shelves.length} {shelves.length === 1 ? "library" : "libraries"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {shelves.map((shelf) => (
              <Link
                key={shelf.id}
                href={`/u/${shelf.username}`}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3.5 hover:border-accent transition-colors"
              >
                {shelf.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={shelf.avatarUrl}
                    alt={shelf.displayName}
                    className="h-10 w-10 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white shrink-0"
                    style={{ backgroundColor: shelf.avatarColor }}
                  >
                    {shelf.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-fg">
                    {shelf.displayName}
                  </div>
                  <div className="font-mono text-xs text-fg-subtle">
                    @{shelf.username} · {shelf.gameCount} games
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5 space-y-2">
      <div className="flex items-center gap-2.5">
        {icon}
        <h3 className="text-sm font-semibold text-fg">{title}</h3>
      </div>
      <p className="text-xs sm:text-sm text-fg-muted leading-relaxed">
        {description}
      </p>
    </div>
  );
}
