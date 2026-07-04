// 搜索功能模块的本地状态（Zustand）。
// 跨页面共享：keyword / page / 当前结果 / 联想词，使得 NavBar 的 /search 跳转能无缝接管。
// 选择放 store 而非局部 state，是为了让 NavBar 输入完进到 /search 后，状态可衔接、避免重复请求。
import { create } from "zustand";
import type {
  MusicProvider,
  SearchSong,
  SearchSuggestion,
} from "@/lib/tauri/commands";

const HISTORY_KEY = "search-history";
const MAX_HISTORY = 10;

export interface SearchHistoryEntry {
  keyword: string;
  provider: MusicProvider;
  at: number;
}

function loadHistory(): SearchHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SearchHistoryEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function saveHistory(list: SearchHistoryEntry[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {}
}

export interface SearchState {
  keyword: string;
  page: number;
  pageSize: number;
  results: SearchSong[];
  suggestions: SearchSuggestion[];
  isSearching: boolean;
  isLoadingSuggestions: boolean;
  hasSearched: boolean;
  /** 上一页是否还有更多结果（results.length >= pageSize 时认为有） */
  hasMore: boolean;
  history: SearchHistoryEntry[];

  setKeyword: (kw: string) => void;
  setPage: (p: number) => void;
  setResults: (r: SearchSong[], page: number) => void;
  setSuggestions: (s: SearchSuggestion[]) => void;
  setIsSearching: (b: boolean) => void;
  setIsLoadingSuggestions: (b: boolean) => void;
  setHasSearched: (b: boolean) => void;
  clearResults: () => void;
  pushHistory: (kw: string, provider: MusicProvider) => void;
  clearHistory: () => void;
  removeHistory: (kw: string, provider: MusicProvider) => void;
  reset: () => void;
}

export const useSearchStore = create<SearchState>((set, get) => ({
  keyword: "",
  page: 1,
  pageSize: 20,
  results: [],
  suggestions: [],
  isSearching: false,
  isLoadingSuggestions: false,
  hasSearched: false,
  hasMore: false,
  history: loadHistory(),

  setKeyword: (kw) => set({ keyword: kw }),
  setPage: (p) => set({ page: p }),
  setResults: (r, page) =>
    set({ results: r, page, hasMore: r.length >= get().pageSize, hasSearched: true }),
  setSuggestions: (s) => set({ suggestions: s }),
  setIsSearching: (b) => set({ isSearching: b }),
  setIsLoadingSuggestions: (b) => set({ isLoadingSuggestions: b }),
  setHasSearched: (b) => set({ hasSearched: b }),
  clearResults: () => set({ results: [], page: 1, hasMore: false, hasSearched: false }),
  pushHistory: (kw, provider) => {
    const trimmed = kw.trim();
    if (!trimmed) return;
    const prev = get().history.filter(
      (h) => !(h.keyword === trimmed && h.provider === provider),
    );
    const next = [{ keyword: trimmed, provider, at: Date.now() }, ...prev].slice(
      0,
      MAX_HISTORY,
    );
    set({ history: next });
    saveHistory(next);
  },
  clearHistory: () => {
    set({ history: [] });
    saveHistory([]);
  },
  removeHistory: (kw, provider) => {
    const next = get().history.filter(
      (h) => !(h.keyword === kw && h.provider === provider),
    );
    set({ history: next });
    saveHistory(next);
  },
  reset: () =>
    set({
      keyword: "",
      page: 1,
      results: [],
      suggestions: [],
      isSearching: false,
      hasSearched: false,
      hasMore: false,
    }),
}));
