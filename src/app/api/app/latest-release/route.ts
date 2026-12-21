import { NextResponse } from "next/server";

const REPO = process.env.POLKA_GITHUB_REPO || "rsx-xxx/polka";

export async function GET() {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${REPO}/releases?per_page=1`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Polka-Web",
        },
        next: { revalidate: 60 },
      }
    );
    if (!res.ok) {
      return NextResponse.json({ error: "Could not reach GitHub" }, { status: 502 });
    }
    const list = (await res.json()) as Array<{
      tag_name?: string;
      html_url?: string;
      published_at?: string;
      prerelease?: boolean;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    }>;
    const latest = list[0];
    if (!latest?.tag_name) {
      return NextResponse.json({ error: "No releases found" }, { status: 404 });
    }
    const apk = (latest.assets || []).find((a) => a.name?.endsWith(".apk"));
    return NextResponse.json({
      tag: latest.tag_name,
      version: latest.tag_name.replace(/^v/, ""),
      prerelease: Boolean(latest.prerelease),
      htmlUrl: latest.html_url || `https://github.com/${REPO}/releases`,
      apkUrl: apk?.browser_download_url || null,
      apkName: apk?.name || null,
      publishedAt: latest.published_at || null,
    });
  } catch {
    return NextResponse.json({ error: "Update check failed" }, { status: 502 });
  }
}
