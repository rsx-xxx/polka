export interface ImportSearchCandidate {
  key: string;
  bggId?: number;
  teseraId?: number;
  teseraAlias?: string;
  titleEn: string;
  titleRu?: string;
  yearPublished?: number;
  coverUrl?: string;
  isExpansion?: boolean;
  parentTitle?: string;
  expansionCount?: number;
  source: "bgg+tesera" | "bgg" | "tesera";
}

export interface ImportedExpansion {
  bggId?: number;
  teseraId?: number;
  teseraAlias?: string;
  titleEn: string;
  titleRu?: string;
  yearPublished?: number;
  coverUrl?: string;
  minPlayers?: number;
  maxPlayers?: number;
  playTimeMin?: number;
  weight?: number;
}

export interface DiscoveredRulebook {
  language: "en" | "ru";
  category: "base" | "expansion" | "cheatsheet";
  title: string;
  urlOrPath?: string;
  type: "pdf" | "markdown";
  content?: string;
}

export interface ImportedGameBundle {
  bggId?: number;
  teseraId?: number;
  teseraAlias?: string;
  isExpansion?: boolean;
  parentBggId?: number;
  titleEn: string;
  titleRu?: string;
  taglineEn?: string;
  taglineRu?: string;
  descEn?: string;
  descRu?: string;
  coverUrl?: string;
  yearPublished?: number;
  minPlayers: number;
  maxPlayers: number;
  bestPlayers: number[];
  recommendedPlayers: number[];
  minPlayTime: number;
  maxPlayTime: number;
  playTimeMin: number;
  weight: number;
  bggRating?: number;
  mechanics: string[];
  expansions: ImportedExpansion[];
  rulebooks: DiscoveredRulebook[];
}
