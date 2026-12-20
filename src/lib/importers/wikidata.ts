import { fetchBggById } from "./bgg";
import type { ImportSearchCandidate } from "./types";

/**
 * Tokenless Wikidata index lookup for board games carrying BGG ID (property P2339).
 * Complements Tesera when searching English titles that lack a Tesera BGG link.
 */
export async function searchWikidataBgg(query: string): Promise<ImportSearchCandidate[]> {
  try {
    const searchUrl = `https://www.wikidata.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      `${query} haswbstatement:P2339`
    )}&srlimit=5&format=json`;
    const searchRes = await fetch(searchUrl, {
      headers: { Accept: "application/json", "User-Agent": "PolkaShelf/1.0 (+self-hosted)" },
      signal: AbortSignal.timeout(4500),
    });
    if (!searchRes.ok) return [];
    const searchJson = (await searchRes.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const qids = (searchJson.query?.search || [])
      .map((s) => s.title)
      .filter((t): t is string => Boolean(t && /^Q\d+$/.test(t)))
      .slice(0, 4);
    if (qids.length === 0) return [];

    const entitiesRes = await fetch(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qids.join("|")}&props=claims|labels&languages=en|ru&format=json`,
      {
        headers: { Accept: "application/json", "User-Agent": "PolkaShelf/1.0 (+self-hosted)" },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!entitiesRes.ok) return [];
    const entitiesJson = (await entitiesRes.json()) as {
      entities?: Record<
        string,
        {
          labels?: { en?: { value?: string }; ru?: { value?: string } };
          claims?: {
            P2339?: Array<{ mainsnak?: { datavalue?: { value?: string } } }>;
          };
        }
      >;
    };

    const bggEntries: Array<{ bggId: number; labelEn?: string; labelRu?: string }> = [];
    for (const qid of qids) {
      const ent = entitiesJson.entities?.[qid];
      const rawId = ent?.claims?.P2339?.[0]?.mainsnak?.datavalue?.value;
      const bggId = Number(rawId);
      if (Number.isInteger(bggId) && bggId > 0) {
        bggEntries.push({
          bggId,
          labelEn: ent?.labels?.en?.value,
          labelRu: ent?.labels?.ru?.value,
        });
      }
    }

    const hydrated = await Promise.all(
      bggEntries.slice(0, 3).map(async (entry): Promise<ImportSearchCandidate | null> => {
        const bgg = await fetchBggById(entry.bggId);
        if (!bgg) return null;
        return {
          key: `bgg:${bgg.bggId}`,
          bggId: bgg.bggId,
          titleEn: bgg.titleEn || entry.labelEn || `BGG #${bgg.bggId}`,
          titleRu: entry.labelRu,
          yearPublished: bgg.yearPublished,
          coverUrl: bgg.coverUrl,
          isExpansion: bgg.isExpansion,
          expansionCount: bgg.expansions.length || undefined,
          source: "bgg",
        };
      })
    );

    return hydrated.filter((x): x is ImportSearchCandidate => x !== null);
  } catch {
    return [];
  }
}
