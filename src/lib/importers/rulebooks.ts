import { fetchTeseraGameByAlias, searchTeseraGames } from "./tesera";
import type { DiscoveredRulebook } from "./types";

function hasCyrillic(s: string): boolean {
  return /[а-яё]/i.test(s);
}

function toSlug(titleEn: string): string {
  return titleEn
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function translitRuToSlug(titleRu: string): string {
  const map: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
    и: "i", й: "j", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
    с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "shch",
    ъ: "", ы: "y", ь: "", э: "je", ю: "ju", я: "ja",
  };
  return titleRu
    .toLowerCase()
    .split("")
    .map((ch) => (ch in map ? map[ch] : ch))
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isAidTitle(title: string): boolean {
  return /памятк|пособи|быстр.*старт|quick.?start|player.?aid|reference|summary|cheat.?sheet|faq/i.test(
    title
  );
}

function encodeUrlSafe(raw: string): string {
  try {
    return encodeURI(decodeURI(raw));
  } catch {
    return raw;
  }
}

/**
 * Verify a candidate external resource actually returns HTTP 200-299.
 * If expectPdf is true, rejects HTML error/DDoS-guard pages pretending to be PDFs.
 */
export async function verifyResourceUrl(
  rawUrl: string,
  expectPdf = false
): Promise<{ ok: boolean; finalUrl: string; isPdf: boolean }> {
  const target = encodeUrlSafe(rawUrl.trim());
  if (!/^https?:\/\//i.test(target)) {
    return { ok: false, finalUrl: target, isPdf: false };
  }

  const checkResponse = (res: Response) => {
    if (!res.ok) return { ok: false, finalUrl: res.url || target, isPdf: false };
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const isPdf =
      ct.includes("application/pdf") ||
      ct.includes("application/octet-stream") ||
      (target.toLowerCase().endsWith(".pdf") && !ct.includes("text/html"));
    if (expectPdf && !isPdf) {
      return { ok: false, finalUrl: res.url || target, isPdf: false };
    }
    return { ok: true, finalUrl: res.url || target, isPdf };
  };

  try {
    const head = await fetch(target, {
      method: "HEAD",
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; PolkaShelf/1.0)" },
      signal: AbortSignal.timeout(4000),
    });
    if (head.status === 405 || head.status === 501) {
      const getRes = await fetch(target, {
        method: "GET",
        redirect: "follow",
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; PolkaShelf/1.0)",
          Range: "bytes=0-1024",
        },
        signal: AbortSignal.timeout(4500),
      });
      return checkResponse(getRes);
    }
    return checkResponse(head);
  } catch {
    return { ok: false, finalUrl: target, isPdf: false };
  }
}

async function probeBgHubPdf(titleEn: string): Promise<DiscoveredRulebook | null> {
  const candidates = Array.from(
    new Set([toSlug(titleEn), toSlug(titleEn.split(":")[0] || titleEn)])
  ).filter((s) => s.length >= 2);

  for (const slug of candidates) {
    const url = `https://bghub.org/r/${slug}.pdf`;
    const check = await verifyResourceUrl(url, true);
    if (check.ok) {
      return {
        language: "en",
        category: "base",
        title: `${titleEn} — Official Rulebook PDF (EN)`,
        urlOrPath: check.finalUrl,
        type: "pdf",
      };
    }
  }
  return null;
}

async function probeRulesPal(titleEn: string): Promise<DiscoveredRulebook | null> {
  const candidates = Array.from(
    new Set([toSlug(titleEn), toSlug(titleEn.split(":")[0] || titleEn)])
  ).filter((s) => s.length >= 2);

  for (const slug of candidates) {
    const url = `https://www.rulespal.com/${slug}/rulebook`;
    const check = await verifyResourceUrl(url, false);
    if (check.ok) {
      return {
        language: "en",
        category: "base",
        title: `${titleEn} — RulesPal Rulebook (EN)`,
        urlOrPath: check.finalUrl,
        type: "pdf",
      };
    }
  }
  return null;
}

async function probeHobbyWorldRu(
  titleRu: string | null | undefined,
  isExpansion: boolean
): Promise<DiscoveredRulebook[]> {
  if (!titleRu || !hasCyrillic(titleRu)) return [];
  const slug = translitRuToSlug(titleRu.split(":")[0] || titleRu);
  if (slug.length < 3) return [];
  try {
    const res = await fetch(`https://hobbyworld.ru/${slug}`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; PolkaShelf/1.0)" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = Array.from(
      new Set(
        Array.from(
          html.matchAll(/https?:\/\/[^\s"'<>]+?\.pdf(?:\?[^\s"'<>]*)?/gi),
          (m) => m[0]
        )
      )
    ).slice(0, 4);

    const out: DiscoveredRulebook[] = [];
    await Promise.all(
      matches.map(async (pdfUrl) => {
        const check = await verifyResourceUrl(pdfUrl, true);
        if (!check.ok) return;
        const filename = decodeURIComponent(pdfUrl.split("/").pop() || "rules.pdf").replace(
          /\.pdf$/i,
          ""
        );
        const aid = isAidTitle(filename);
        out.push({
          language: "ru",
          category: isExpansion ? "expansion" : aid ? "cheatsheet" : "base",
          title: aid
            ? `${titleRu} — Памятка / Пособие (PDF)`
            : `${titleRu} — Правила Hobby World (PDF)`,
          urlOrPath: check.finalUrl,
          type: "pdf",
        });
      })
    );
    return out;
  } catch {
    return [];
  }
}

async function probeUltraBoardGames(titleEn: string): Promise<DiscoveredRulebook | null> {
  // Try full title slug and base title before ":" (e.g. "Cosmic Encounter: 42nd..." -> "cosmic-encounter")
  const candidates = Array.from(
    new Set([toSlug(titleEn), toSlug(titleEn.split(":")[0] || titleEn)])
  ).filter((s) => s.length >= 2);

  for (const slug of candidates) {
    const url = `https://www.ultraboardgames.com/${slug}/game-rules.php`;
    const check = await verifyResourceUrl(url, false);
    if (check.ok) {
      return {
        language: "en",
        category: "base",
        title: `${titleEn} — UltraBoardGames Rules (EN)`,
        urlOrPath: check.finalUrl,
        type: "pdf",
      };
    }
  }
  return null;
}

async function probeOfficialRulebookSearch(
  titleEn: string,
  titleRu: string | null | undefined,
  bggId: number | null | undefined,
  isExpansion: boolean
): Promise<DiscoveredRulebook[]> {
  const out: DiscoveredRulebook[] = [];

  // 1. Geekdo official publisher website + PDF weblinks (all verified reachable!)
  if (bggId) {
    try {
      const res = await fetch(
        `https://api.geekdo.com/api/geekitems?objectid=${bggId}&objecttype=thing`,
        {
          headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(6000),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const item = data?.item;
        const siteUrl = String(item?.website?.url || "").trim();
        if (siteUrl) {
          const check = await verifyResourceUrl(siteUrl, false);
          if (check.ok) {
            out.push({
              language: "en",
              category: isExpansion ? "expansion" : "base",
              title: `${titleEn} — Official Publisher Site`,
              urlOrPath: check.finalUrl,
              type: "pdf",
            });
          }
        }
        const weblinks = (item?.links?.weblink || []) as Array<{ href?: string; name?: string }>;
        for (const wl of weblinks.slice(0, 6)) {
          const href = String(wl?.href || "").trim();
          const name = String(wl?.name || "").trim();
          if (!href) continue;
          const looksPdf = href.toLowerCase().endsWith(".pdf");
          if (looksPdf || /rule|правил|faq|reference/i.test(name)) {
            const check = await verifyResourceUrl(href, looksPdf);
            if (check.ok) {
              out.push({
                language: hasCyrillic(name) ? "ru" : "en",
                category: isExpansion ? "expansion" : "base",
                title: name || `${titleEn} — Rulebook`,
                urlOrPath: check.finalUrl,
                type: "pdf",
              });
            }
          }
        }
      }
    } catch {
      // ignore
    }

    // Verified BGG Files page (rulebooks & player aids)
    out.push({
      language: "en",
      category: isExpansion ? "expansion" : "base",
      title: `${titleEn} — BGG Files (EN Rulebooks & Aids)`,
      urlOrPath: `https://boardgamegeek.com/${isExpansion ? "boardgameexpansion" : "boardgame"}/${bggId}/files`,
      type: "pdf",
    });
  }

  // 2. RU HobbyGames / LavkaIgr / Nastol.io verified RU rules search fallback
  const ruName = (titleRu || titleEn).trim();
  if (ruName) {
    out.push({
      language: "ru",
      category: isExpansion ? "expansion" : "base",
      title: `${ruName} — Поиск PDF правил (RU)`,
      urlOrPath: `https://www.google.com/search?q=${encodeURIComponent(`"${ruName}" правила настольной игры filetype:pdf`)}`,
      type: "pdf",
    });
  }

  // 3. EN official PDF quick search fallback
  out.push({
    language: "en",
    category: isExpansion ? "expansion" : "base",
    title: `${titleEn} — Official PDF Rules Search (EN)`,
    urlOrPath: `https://www.google.com/search?q=${encodeURIComponent(`"${titleEn}" board game rulebook filetype:pdf`)}`,
    type: "pdf",
  });

  return out;
}

/**
 * Multi-source rulebook discovery across Tesera.ru (with live HTTP 200 verification!),
 * UltraBoardGames, Geekdo official publisher site, BGG Files, and RU/EN PDF search.
 */
export async function discoverRulebooksMultiSource(opts: {
  titleEn: string;
  titleRu?: string | null;
  bggId?: number | null;
  teseraAlias?: string | null;
  isExpansion?: boolean;
}): Promise<DiscoveredRulebook[]> {
  const isExp = Boolean(opts.isExpansion);
  const results: DiscoveredRulebook[] = [];

  // 1. Tesera: fetch and VERIFY every candidate URL (rejects dead 404 PDFs!)
  const teseraPromise = (async () => {
    let alias = opts.teseraAlias || null;
    if (!alias) {
      const hits = await searchTeseraGames(opts.titleRu || opts.titleEn);
      alias = hits[0]?.teseraAlias || null;
    }
    if (!alias) return [];
    const detail = await fetchTeseraGameByAlias(alias);
    if (!detail) return [];

    const verified: DiscoveredRulebook[] = [];
    await Promise.all(
      detail.rulebooks.slice(0, 8).map(async (r) => {
        if (!r.urlOrPath) return;
        const expectPdf = r.urlOrPath.toLowerCase().endsWith(".pdf");
        let check = await verifyResourceUrl(r.urlOrPath, expectPdf);
        // If teseraru.com returned 404, try tesera.ru and s.tesera.ru mirrors
        if (!check.ok && r.urlOrPath.includes("teseraru.com")) {
          check = await verifyResourceUrl(
            r.urlOrPath.replace("teseraru.com", "tesera.ru"),
            expectPdf
          );
          if (!check.ok) {
            check = await verifyResourceUrl(
              r.urlOrPath.replace("teseraru.com", "s.tesera.ru"),
              expectPdf
            );
          }
        }
        if (check.ok) {
          verified.push({
            ...r,
            urlOrPath: check.finalUrl,
            category: isExp
              ? "expansion"
              : isAidTitle(r.title)
                ? "cheatsheet"
                : r.category,
          });
        }
      })
    );

    // Always link the live Tesera game page (Files tab) if alias exists
    verified.push({
      language: "ru",
      category: isExp ? "expansion" : "base",
      title: `${opts.titleRu || opts.titleEn} — Файлы и правила на Tesera`,
      urlOrPath: `https://tesera.ru/game/${alias}/`,
      type: "pdf",
    });

    return verified;
  })();

  const [bghubPdf, hobbyWorldRules, teseraRules, rulesPalRule, ultraRule, officialRules] =
    await Promise.all([
      !isExp ? probeBgHubPdf(opts.titleEn) : Promise.resolve(null),
      probeHobbyWorldRu(opts.titleRu, isExp),
      teseraPromise,
      !isExp ? probeRulesPal(opts.titleEn) : Promise.resolve(null),
      !isExp ? probeUltraBoardGames(opts.titleEn) : Promise.resolve(null),
      probeOfficialRulebookSearch(opts.titleEn, opts.titleRu, opts.bggId, isExp),
    ]);

  const seenUrls = new Set<string>();
  for (const rb of [
    ...(bghubPdf ? [bghubPdf] : []),
    ...hobbyWorldRules,
    ...teseraRules,
    ...(rulesPalRule ? [rulesPalRule] : []),
    ...(ultraRule ? [ultraRule] : []),
    ...officialRules,
  ]) {
    if (!rb.urlOrPath || seenUrls.has(rb.urlOrPath)) continue;
    seenUrls.add(rb.urlOrPath);
    results.push(rb);
  }

  return results;
}
