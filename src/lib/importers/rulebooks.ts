import { fetchTeseraGameByAlias, searchTeseraGames } from "./tesera";
import type { DiscoveredRulebook } from "./types";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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

function slugCandidates(titleEn: string): string[] {
  const base = titleEn.split(":")[0] || titleEn;
  const withoutEdition = titleEn
    .replace(/\b(\d+(?:st|nd|rd|th)\s+anniversary|revised|second|third|deluxe|collector'?s?)\s+edition\b/gi, "")
    .trim();
  return Array.from(
    new Set([toSlug(titleEn), toSlug(withoutEdition), toSlug(base)])
  ).filter((s) => s.length >= 2);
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
  return /памятк|pamyatk|пособи|posobi|быстр.*старт|quick.?start|player.?aid|reference|summary|cheat.?sheet|faq|orderofgamers/i.test(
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

function extractPdfUrls(html: string, baseUrl: string, limit = 4): string[] {
  const found = new Set<string>();
  for (const m of html.matchAll(/https?:\/\/[^\s"'<>]+?\.pdf(?:\?[^\s"'<>]*)?/gi)) {
    found.add(m[0]);
  }
  for (const m of html.matchAll(/href=["']([^"'<>]+?\.pdf(?:\?[^"'<>]*)?)["']/gi)) {
    try {
      found.add(new URL(m[1], baseUrl).toString());
    } catch {
      // ignore invalid relative URL
    }
  }
  return Array.from(found)
    .filter((u) => !/bw[_-]|black.?and.?white|print.?friendly|printer/i.test(u))
    .slice(0, limit);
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
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(4500),
    });
    if (head.status === 405 || head.status === 501 || head.status === 403) {
      const getRes = await fetch(target, {
        method: "GET",
        redirect: "follow",
        headers: {
          "User-Agent": UA,
          Range: "bytes=0-1024",
        },
        signal: AbortSignal.timeout(5000),
      });
      return checkResponse(getRes);
    }
    return checkResponse(head);
  } catch {
    return { ok: false, finalUrl: target, isPdf: false };
  }
}

async function fetchHtml(url: string, timeoutMs = 5500): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/** 1. BGHub direct PDF rulebooks (bghub.org/r/<slug>.pdf) */
async function probeBgHubPdf(titleEn: string): Promise<DiscoveredRulebook | null> {
  for (const slug of slugCandidates(titleEn)) {
    const check = await verifyResourceUrl(`https://bghub.org/r/${slug}.pdf`, true);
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

/** 2. Esoteric Order of Gamers — famous full-color Rules Summaries & Player Aids (PDF) */
async function probeOrderOfGamers(titleEn: string): Promise<DiscoveredRulebook[]> {
  for (const slug of slugCandidates(titleEn)) {
    const pageUrl = `https://www.orderofgamers.com/games/${slug}/`;
    const html = await fetchHtml(pageUrl);
    if (!html) continue;
    const pdfs = extractPdfUrls(html, pageUrl, 3);
    const out: DiscoveredRulebook[] = [];
    await Promise.all(
      pdfs.map(async (pdfUrl) => {
        const check = await verifyResourceUrl(pdfUrl, true);
        if (!check.ok) return;
        out.push({
          language: "en",
          category: "cheatsheet",
          title: `${titleEn} — Order of Gamers Rules Summary & Player Aid (PDF)`,
          urlOrPath: check.finalUrl,
          type: "pdf",
        });
      })
    );
    if (out.length > 0) return out;
  }
  return [];
}

/** 3. OfficialGameRules.org — direct rulebook PDFs */
async function probeOfficialGameRules(titleEn: string): Promise<DiscoveredRulebook[]> {
  for (const slug of slugCandidates(titleEn)) {
    const pageUrl = `https://www.officialgamerules.org/board-games/${slug}`;
    const html = await fetchHtml(pageUrl);
    if (!html) continue;
    const pdfs = extractPdfUrls(html, pageUrl, 2);
    const out: DiscoveredRulebook[] = [];
    await Promise.all(
      pdfs.map(async (pdfUrl) => {
        const check = await verifyResourceUrl(pdfUrl, true);
        if (!check.ok) return;
        out.push({
          language: "en",
          category: "base",
          title: `${titleEn} — OfficialGameRules Rulebook (PDF)`,
          urlOrPath: check.finalUrl,
          type: "pdf",
        });
      })
    );
    if (out.length > 0) return out;
  }
  return [];
}

/** 4. BoardGameCapital — direct rulebook PDFs */
async function probeBoardGameCapital(titleEn: string): Promise<DiscoveredRulebook[]> {
  for (const slug of slugCandidates(titleEn)) {
    const direct = await verifyResourceUrl(
      `https://www.boardgamecapital.com/game_rules/${slug}.pdf`,
      true
    );
    if (direct.ok) {
      return [
        {
          language: "en",
          category: "base",
          title: `${titleEn} — BoardGameCapital Rulebook (PDF)`,
          urlOrPath: direct.finalUrl,
          type: "pdf",
        },
      ];
    }
    const pageUrl = `https://www.boardgamecapital.com/${slug}-rules.htm`;
    const html = await fetchHtml(pageUrl);
    if (!html) continue;
    const pdfs = extractPdfUrls(html, pageUrl, 2);
    for (const pdfUrl of pdfs) {
      const check = await verifyResourceUrl(pdfUrl, true);
      if (check.ok) {
        return [
          {
            language: "en",
            category: "base",
            title: `${titleEn} — BoardGameCapital Rulebook (PDF)`,
            urlOrPath: check.finalUrl,
            type: "pdf",
          },
        ];
      }
    }
  }
  return [];
}

/** 5. RulesPal — complete structured online rulebooks */
async function probeRulesPal(titleEn: string): Promise<DiscoveredRulebook | null> {
  for (const slug of slugCandidates(titleEn)) {
    const check = await verifyResourceUrl(`https://www.rulespal.com/${slug}/rulebook`, false);
    if (check.ok) {
      return {
        language: "en",
        category: "base",
        title: `${titleEn} — RulesPal Online Rulebook (EN)`,
        urlOrPath: check.finalUrl,
        type: "pdf",
      };
    }
  }
  return null;
}

/** 6. UltraBoardGames — complete online EN rules */
async function probeUltraBoardGames(titleEn: string): Promise<DiscoveredRulebook | null> {
  for (const slug of slugCandidates(titleEn)) {
    const check = await verifyResourceUrl(
      `https://www.ultraboardgames.com/${slug}/game-rules.php`,
      false
    );
    if (check.ok && /game-rules\.php/i.test(check.finalUrl)) {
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

/** 7. HobbyWorld RU — direct RU PDF rulebooks & quick-start aids */
async function probeHobbyWorldRu(
  titleRu: string | null | undefined,
  isExpansion: boolean
): Promise<DiscoveredRulebook[]> {
  if (!titleRu || !hasCyrillic(titleRu)) return [];
  const slugs = Array.from(
    new Set([translitRuToSlug(titleRu), translitRuToSlug(titleRu.split(":")[0] || titleRu)])
  ).filter((s) => s.length >= 3);

  for (const slug of slugs) {
    const pageUrl = `https://hobbyworld.ru/${slug}`;
    const html = await fetchHtml(pageUrl);
    if (!html) continue;
    const pdfs = extractPdfUrls(html, pageUrl, 4);
    const out: DiscoveredRulebook[] = [];
    await Promise.all(
      pdfs.map(async (pdfUrl) => {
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
            ? `${titleRu} — Памятка / Пособие Hobby World (PDF)`
            : `${titleRu} — Правила Hobby World (PDF)`,
          urlOrPath: check.finalUrl,
          type: "pdf",
        });
      })
    );
    if (out.length > 0) return out;
  }
  return [];
}

/** 8. HobbyGames RU search -> product page -> direct RU PDF rulebooks */
async function probeHobbyGamesSearchRu(
  titleRu: string | null | undefined,
  isExpansion: boolean
): Promise<DiscoveredRulebook[]> {
  if (!titleRu || !hasCyrillic(titleRu)) return [];
  const query = (titleRu.split(":")[0] || titleRu).trim();
  if (query.length < 3) return [];
  const searchUrl = `https://hobbygames.ru/catalog/search?keyword=${encodeURIComponent(query)}`;
  const html = await fetchHtml(searchUrl);
  if (!html) return [];

  // Extract first product link from search results (never scrape promo PDFs from the search page itself)
  const productMatch = html.match(/href=["'](https?:\/\/hobbygames\.ru\/[a-z0-9-]+)["']/i);
  const candidatePdfs = new Set<string>();
  const junkPdfRe = /akci|skidk|policy|politika|oferta|dogovor|privacy|terms|catalog|katalog/i;

  if (productMatch?.[1]) {
    const prodHtml = await fetchHtml(productMatch[1]);
    if (prodHtml) {
      for (const p of extractPdfUrls(prodHtml, productMatch[1], 3)) {
        if (!junkPdfRe.test(p)) candidatePdfs.add(p);
      }
    }
  }

  const out: DiscoveredRulebook[] = [];
  await Promise.all(
    Array.from(candidatePdfs).map(async (pdfUrl) => {
      const check = await verifyResourceUrl(pdfUrl, true);
      if (!check.ok) return;
      const aid = isAidTitle(pdfUrl);
      out.push({
        language: "ru",
        category: isExpansion ? "expansion" : aid ? "cheatsheet" : "base",
        title: aid
          ? `${titleRu} — Памятка HobbyGames (PDF)`
          : `${titleRu} — Правила HobbyGames (PDF)`,
        urlOrPath: check.finalUrl,
        type: "pdf",
      });
    })
  );
  return out;
}

/** 9. GaGa Games RU search -> product page -> direct RU PDF rulebooks */
async function probeGaGaRu(
  titleRu: string | null | undefined,
  titleEn: string,
  isExpansion: boolean
): Promise<DiscoveredRulebook[]> {
  const query = ((titleRu && hasCyrillic(titleRu) ? titleRu : titleEn).split(":")[0] || "").trim();
  if (query.length < 3) return [];
  const searchUrl = `https://gaga.ru/search/?q=${encodeURIComponent(query)}`;
  const html = await fetchHtml(searchUrl);
  if (!html) return [];

  const m = html.match(/href=["'](\/game\/[a-z0-9-]+\/?)["']/i);
  if (!m?.[1]) return [];
  const gameUrl = `https://gaga.ru${m[1]}`;
  const gameHtml = await fetchHtml(gameUrl);
  if (!gameHtml) return [];

  const pdfs = extractPdfUrls(gameHtml, gameUrl, 3);
  const out: DiscoveredRulebook[] = [];
  await Promise.all(
    pdfs.map(async (pdfUrl) => {
      const check = await verifyResourceUrl(pdfUrl, true);
      if (!check.ok) return;
      const aid = isAidTitle(pdfUrl);
      out.push({
        language: "ru",
        category: isExpansion ? "expansion" : aid ? "cheatsheet" : "base",
        title: aid
          ? `${titleRu || titleEn} — Памятка GaGa Games (PDF)`
          : `${titleRu || titleEn} — Правила GaGa Games (PDF)`,
        urlOrPath: check.finalUrl,
        type: "pdf",
      });
    })
  );
  return out;
}

/** 10. Geekdo official publisher site (also crawled for PDF rulebooks!) + BGG Files + search fallbacks */
async function probeOfficialRulebookSearch(
  titleEn: string,
  titleRu: string | null | undefined,
  bggId: number | null | undefined,
  isExpansion: boolean
): Promise<DiscoveredRulebook[]> {
  const out: DiscoveredRulebook[] = [];

  if (bggId) {
    try {
      const res = await fetch(
        `https://api.geekdo.com/api/geekitems?objectid=${bggId}&objecttype=thing`,
        {
          headers: { Accept: "application/json", "User-Agent": UA },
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
            // Also crawl the publisher's page for direct PDF rulebooks!
            const pubHtml = await fetchHtml(check.finalUrl, 4500);
            if (pubHtml) {
              const pubPdfs = extractPdfUrls(pubHtml, check.finalUrl, 2);
              for (const pdfUrl of pubPdfs) {
                const pdfCheck = await verifyResourceUrl(pdfUrl, true);
                if (pdfCheck.ok) {
                  out.push({
                    language: "en",
                    category: isExpansion
                      ? "expansion"
                      : isAidTitle(pdfUrl)
                        ? "cheatsheet"
                        : "base",
                    title: `${titleEn} — Publisher Official PDF`,
                    urlOrPath: pdfCheck.finalUrl,
                    type: "pdf",
                  });
                }
              }
            }
          }
        }
      }
    } catch {
      // ignore
    }

    out.push({
      language: "en",
      category: isExpansion ? "expansion" : "base",
      title: `${titleEn} — BGG Files (EN Rulebooks & Aids)`,
      urlOrPath: `https://boardgamegeek.com/${isExpansion ? "boardgameexpansion" : "boardgame"}/${bggId}/files`,
      type: "pdf",
    });
  }

  return out;
}

/** 11. YouTube "How to Play" video rules (EN + RU, Cyrillic-verified for RU) */
async function probeYouTubeVideo(
  query: string,
  requireCyrillic = false,
  accepts?: (videoTitle: string) => boolean
): Promise<string | null> {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  try {
    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": requireCyrillic ? "ru-RU,ru;q=0.9" : "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const re =
      /"videoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})"[\s\S]{0,600}?"title":\{"runs":\[\{"text":"([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const videoId = m[1];
      const title = m[2] || "";
      if (requireCyrillic && !hasCyrillic(title)) continue;
      if (accepts && !accepts(title)) continue;
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
    if (!requireCyrillic && !accepts) {
      const fallback = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
      return fallback?.[1] ? `https://www.youtube.com/watch?v=${fallback[1]}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Matches video titles that name the expansion itself, e.g. "Fey" or "Mistwalkers".
 * YouTube otherwise answers expansion queries with base game videos.
 */
export function mentionsExpansion(titles: Array<string | null | undefined>) {
  const generic = /^(?:the|and|for|expansion|promo|cards?|pack|mini|player|дополнение|промо|набор|карты)$/i;
  const nameWords = titles.filter(Boolean).map((t) => {
    const name = t!.split(/:\s|\s[–—-]\s|\.\s/).pop() || "";
    return (name.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !generic.test(w));
  });
  return (videoTitle: string) => {
    const words = new Set(videoTitle.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
    return nameWords.some(
      (name) => name.length > 0 && name.filter((w) => words.has(w)).length >= Math.ceil(name.length / 2)
    );
  };
}

async function probeYouTubeRules(
  titleEn: string,
  titleRu: string | null | undefined,
  isExpansion: boolean
): Promise<DiscoveredRulebook[]> {
  const out: DiscoveredRulebook[] = [];
  const enQuery = `${titleEn} how to play board game rules`;
  const ruBase = titleRu && hasCyrillic(titleRu) ? titleRu : titleEn;
  const ruQuery = `${ruBase} правила настольной игры как играть`;

  const accepts = isExpansion ? mentionsExpansion([titleEn, titleRu]) : undefined;

  const [enVideo, ruVideo] = await Promise.all([
    probeYouTubeVideo(enQuery, false, accepts),
    probeYouTubeVideo(ruQuery, true, accepts),
  ]);

  // A search results page says nothing about an expansion, so it is only a fallback for base games
  if (enVideo || !isExpansion) out.push({
    language: "en",
    category: isExpansion ? "expansion" : "base",
    title: `${titleEn} — How to Play (YouTube EN)`,
    urlOrPath: enVideo || `https://www.youtube.com/results?search_query=${encodeURIComponent(enQuery)}`,
    type: "pdf",
  });

  if (ruVideo || !isExpansion) out.push({
    language: "ru",
    category: isExpansion ? "expansion" : "base",
    title: `${ruBase} — Видеоправила (YouTube RU)`,
    urlOrPath: ruVideo || `https://www.youtube.com/results?search_query=${encodeURIComponent(ruQuery)}`,
    type: "pdf",
  });

  return out;
}

/**
 * Multi-source automatic rulebook & player-aid discovery across:
 * EN PDFs & Aids: BGHub, Esoteric Order of Gamers (aids), OfficialGameRules, BoardGameCapital, Publisher Sites
 * EN Online: RulesPal, UltraBoardGames, BGG Files
 * RU PDFs & Aids: HobbyWorld, HobbyGames, GaGa Games, Tesera.ru (with mirror fallback)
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

    verified.push({
      language: "ru",
      category: isExp ? "expansion" : "base",
      title: `${opts.titleRu || opts.titleEn} — Файлы и правила на Tesera`,
      urlOrPath: `https://tesera.ru/game/${alias}/`,
      type: "pdf",
    });

    return verified;
  })();

  const [
    bghubPdf,
    oogAids,
    ogrPdfs,
    bgcPdfs,
    hobbyWorldRules,
    hobbyGamesRules,
    gagaRules,
    teseraRules,
    rulesPalRule,
    ultraRule,
    youtubeRules,
    officialRules,
  ] = await Promise.all([
    !isExp ? probeBgHubPdf(opts.titleEn) : Promise.resolve(null),
    !isExp ? probeOrderOfGamers(opts.titleEn) : Promise.resolve([]),
    !isExp ? probeOfficialGameRules(opts.titleEn) : Promise.resolve([]),
    !isExp ? probeBoardGameCapital(opts.titleEn) : Promise.resolve([]),
    probeHobbyWorldRu(opts.titleRu, isExp),
    probeHobbyGamesSearchRu(opts.titleRu, isExp),
    probeGaGaRu(opts.titleRu, opts.titleEn, isExp),
    teseraPromise,
    !isExp ? probeRulesPal(opts.titleEn) : Promise.resolve(null),
    !isExp ? probeUltraBoardGames(opts.titleEn) : Promise.resolve(null),
    probeYouTubeRules(opts.titleEn, opts.titleRu, isExp),
    probeOfficialRulebookSearch(opts.titleEn, opts.titleRu, opts.bggId, isExp),
  ]);

  const seenUrls = new Set<string>();
  const ordered: DiscoveredRulebook[] = [
    ...(bghubPdf ? [bghubPdf] : []),
    ...ogrPdfs,
    ...bgcPdfs,
    ...oogAids,
    ...hobbyWorldRules,
    ...hobbyGamesRules,
    ...gagaRules,
    ...teseraRules,
    ...(rulesPalRule ? [rulesPalRule] : []),
    ...(ultraRule ? [ultraRule] : []),
    ...youtubeRules,
    ...officialRules,
  ];

  for (const rb of ordered) {
    if (!rb.urlOrPath || seenUrls.has(rb.urlOrPath)) continue;
    seenUrls.add(rb.urlOrPath);
    results.push(rb);
  }

  return results;
}
