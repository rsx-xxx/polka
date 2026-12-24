"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "en" | "ru";
export type ThemeMode = "dark" | "light";

const dictionary = {
  en: {
    shelf: "Shelf",
    plays: "Plays & Stats",
    nights: "Game Nights",
    addGame: "Add Game",
    searchPlaceholder: "Filter shelf by title or mechanic...",
    playersAny: "Any count",
    playersSuffix: "P",
    bestAt: "Best at",
    maxTimeAny: "Any time",
    weightAny: "Any weight",
    weightLight: "Light <2.2",
    weightMedium: "Medium 2.2–3.3",
    weightHeavy: "Heavy 3.3+",
    hasRuRules: "RU Rules",
    hasExpansions: "Expansions",
    resetFilters: "Reset",
    gamesCount: "boxes",
    noMatches: "No boxes fit these table constraints.",
    clearFilters: "Clear filters",
    players: "Players",
    playTime: "Play time",
    min: "min",
    complexity: "Weight",
    expansionsOwned: "Expansions at the table",
    hostNotes: "Host Notes",
    rulesAndRef: "Rules & Quick Reference",
    baseRules: "Base Rules",
    cheatSheet: "Quick Cheat Sheet",
    scoreCalculator: "Score Sheet",
    recentPlays: "Recent Plays",
    openPdf: "Open PDF",
    addRulebook: "Attach Rulebook",
    noRulesYet: "No rulebook attached for this language yet.",
    rulesSearching: "Searching rulebook and player-aid sources automatically…",
    switchLangHint: "Switch language toggle above to view rules in the other language.",
    signIn: "Sign in",
    signOut: "Sign out",
    myShelf: "My Shelf",
    inviteFriend: "Invite Friend",
    planNight: "Host Game Night",
    allShelves: "Shelves",
    savePlay: "Save to Play Log",
    winner: "Winner",
    round: "Round",
    total: "Total",
    addPlayer: "Add player",
    sessionNotes: "Session notes (memorable moments, variant...)",
    durationMin: "Duration (min)",
    savedPlayToast: "Play logged to history",
    importCmdHint: "Search BGG + Tesera, or paste BGG ID / URL...",
    importing: "Importing...",
    importOneClick: "Add to Shelf",
    alreadyOnShelf: "On Shelf",
    owned: "Owned",
    notOwned: "Unowned",
    votes: "votes",
    vote: "Vote",
    voted: "Voted",
    yourName: "Your name at the table",
    fitsGroup: "Fits group",
    leaderboards: "Leaderboards",
    winRate: "Win rate",
    totalPlays: "Plays",
    mostPlayed: "Most Played Boxes",
  },
  ru: {
    shelf: "Полка",
    plays: "Партии и стата",
    nights: "Игротеки",
    addGame: "Добавить",
    searchPlaceholder: "Поиск по названию или механике...",
    playersAny: "Любой состав",
    playersSuffix: "игр.",
    bestAt: "Лучше в",
    maxTimeAny: "Любое время",
    weightAny: "Любая сложность",
    weightLight: "Лёгкие <2.2",
    weightMedium: "Средние 2.2–3.3",
    weightHeavy: "Сложные 3.3+",
    hasRuRules: "Правила RU",
    hasExpansions: "С допами",
    resetFilters: "Сброс",
    gamesCount: "коробок",
    noMatches: "Под такие параметры партий на полке не нашлось.",
    clearFilters: "Сбросить фильтры",
    players: "Игроки",
    playTime: "Время партии",
    min: "мин",
    complexity: "Сложность",
    expansionsOwned: "Дополнения в коробке",
    hostNotes: "Заметки владельца",
    rulesAndRef: "Правила и памятки",
    baseRules: "База",
    cheatSheet: "Памятка",
    scoreCalculator: "Подсчёт очков",
    recentPlays: "Последние партии",
    openPdf: "Открыть PDF",
    addRulebook: "Добавить правила",
    noRulesYet: "Для этого языка правила пока не прикреплены.",
    rulesSearching: "Ищем правила и памятки в источниках автоматически…",
    switchLangHint: "Переключите EN | RU выше, чтобы открыть правила на другом языке.",
    signIn: "Войти",
    signOut: "Выйти",
    myShelf: "Моя полка",
    inviteFriend: "Позвать друга",
    planNight: "Собрать игротеку",
    allShelves: "Полки",
    savePlay: "Записать в историю",
    winner: "Победитель",
    round: "Раунд",
    total: "Итог",
    addPlayer: "Игрок",
    sessionNotes: "Заметки о партии (хайлайты, сценарий...)",
    durationMin: "Длительность (мин)",
    savedPlayToast: "Партия сохранена в историю",
    importCmdHint: "Поиск по BGG + Tesera (на EN или RU) или ссылка BGG...",
    importing: "Импорт...",
    importOneClick: "На полку",
    alreadyOnShelf: "На полке",
    owned: "Есть",
    notOwned: "Нет",
    votes: "гол.",
    vote: "Хочу играть",
    voted: "Выбрано",
    yourName: "Ваше имя за столом",
    fitsGroup: "Подходит составу",
    leaderboards: "Таблица лидеров",
    winRate: "Победы",
    totalPlays: "Партий",
    mostPlayed: "Чаще всего на столе",
  },
} as const;

export type DictKey = keyof typeof dictionary.en;

export type CmdTarget = "shelf" | "wishlist";

interface UIPreferencesContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: DictKey) => string;
  pick: (en?: string | null, ru?: string | null) => string;
  theme: ThemeMode;
  toggleTheme: () => void;
  cmdOpen: boolean;
  setCmdOpen: (open: boolean) => void;
  cmdQuery: string;
  setCmdQuery: (q: string) => void;
  openCmdWithQuery: (q: string) => void;
  /** Where the add-game window puts games */
  cmdTarget: CmdTarget;
  setCmdTarget: (target: CmdTarget) => void;
}

const UIPreferencesContext = createContext<UIPreferencesContextValue | null>(null);

export function UIPreferencesProvider({
  initialLang = "ru",
  initialTheme = "dark",
  children,
}: {
  initialLang?: Lang;
  initialTheme?: ThemeMode;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [cmdTarget, setCmdTarget] = useState<CmdTarget>("shelf");

  const openCmdWithQuery = (q: string) => {
    setCmdQuery(q);
    setCmdOpen(true);
  };

  useEffect(() => {
    const savedLang = window.localStorage.getItem("polka_lang") as Lang | null;
    if (savedLang === "en" || savedLang === "ru") {
      setLangState(savedLang);
    }

    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const resolveDeviceTheme = (): ThemeMode => {
      const tgScheme = (
        window as unknown as { Telegram?: { WebApp?: { colorScheme?: string } } }
      ).Telegram?.WebApp?.colorScheme;
      if (tgScheme === "light" || tgScheme === "dark") return tgScheme;
      return mq.matches ? "light" : "dark";
    };

    const manualOverride = window.localStorage.getItem("polka_theme_manual") as ThemeMode | null;
    const initialResolved: ThemeMode =
      manualOverride === "light" || manualOverride === "dark"
        ? manualOverride
        : resolveDeviceTheme();
    setTheme(initialResolved);
    document.documentElement.setAttribute("data-theme", initialResolved);
    document.cookie = `polka_theme=${initialResolved}; path=/; max-age=31536000; samesite=lax`;

    const onSystemChange = (e: MediaQueryListEvent) => {
      if (window.localStorage.getItem("polka_theme_manual")) return;
      const next: ThemeMode = e.matches ? "light" : "dark";
      setTheme(next);
      document.documentElement.setAttribute("data-theme", next);
      document.cookie = `polka_theme=${next}; path=/; max-age=31536000; samesite=lax`;
    };
    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, [initialTheme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    window.localStorage.setItem("polka_lang", next);
    document.cookie = `polka_lang=${next}; path=/; max-age=31536000; samesite=lax`;
  };

  const toggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    window.localStorage.setItem("polka_theme_manual", next);
    window.localStorage.setItem("polka_theme", next);
    document.cookie = `polka_theme=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.setAttribute("data-theme", next);
  };

  const t = (key: DictKey): string => dictionary[lang][key] ?? dictionary.en[key];

  const pick = (en?: string | null, ru?: string | null): string => {
    if (lang === "ru") return (ru && ru.trim()) || (en && en.trim()) || "";
    return (en && en.trim()) || (ru && ru.trim()) || "";
  };

  return (
    <UIPreferencesContext.Provider
      value={{
        lang,
        setLang,
        t,
        pick,
        theme,
        toggleTheme,
        cmdOpen,
        setCmdOpen,
        cmdQuery,
        setCmdQuery,
        openCmdWithQuery,
        cmdTarget,
        setCmdTarget,
      }}
    >
      {children}
    </UIPreferencesContext.Provider>
  );
}

export function useUI() {
  const ctx = useContext(UIPreferencesContext);
  if (!ctx) throw new Error("useUI must be used inside UIPreferencesProvider");
  return ctx;
}
