import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const REPO = process.env.POLKA_GITHUB_REPO || "rsx-xxx/polka";

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split("-")[0].split(".").map((n) => Number(n) || 0);
  const pb = b.replace(/^v/i, "").split("-")[0].split(".").map((n) => Number(n) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function GET() {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${REPO}/releases?per_page=30`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Polka-Web",
        },
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return NextResponse.json({ error: "Could not reach GitHub" }, { status: 502 });
    }
    const list = (await res.json()) as Array<{
      tag_name?: string;
      html_url?: string;
      published_at?: string;
      draft?: boolean;
      prerelease?: boolean;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    }>;

    const valid = list.filter((r) => !r.draft && Boolean(r.tag_name));
    if (valid.length === 0) {
      return NextResponse.json({ error: "No releases found" }, { status: 404 });
    }

    // Prefer stable (non-prerelease) releases with an APK asset & highest semver
    const stableWithApk = valid.filter(
      (r) => !r.prerelease && (r.assets || []).some((a) => a.name?.endsWith(".apk"))
    );
    const stable = valid.filter((r) => !r.prerelease);
    const pool = stableWithApk.length > 0 ? stableWithApk : stable.length > 0 ? stable : valid;
    pool.sort((a, b) => compareSemver(b.tag_name || "0.0.0", a.tag_name || "0.0.0"));
    const latest = pool[0];

    const apk = (latest.assets || []).find((a) => a.name?.endsWith(".apk"));
    return NextResponse.json(
      {
        tag: latest.tag_name,
        version: (latest.tag_name || "").replace(/^v/i, ""),
        prerelease: Boolean(latest.prerelease),
        htmlUrl: latest.html_url || `https://github.com/${REPO}/releases`,
        apkUrl: apk?.browser_download_url || null,
        apkName: apk?.name || null,
        publishedAt: latest.published_at || null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Update check failed" }, { status: 502 });
  }
}
