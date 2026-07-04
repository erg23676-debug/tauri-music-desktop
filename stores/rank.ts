// 排行榜全局状态（Zustand），持久化到 localStorage。
// 每个音源独立缓存，切换音源自动读取缓存，不重复请求。
// 用户手动刷新才清除缓存并重新拉取。
import { create } from "zustand";
import type { MusicProvider, RankListResult } from "@/lib/tauri/commands";

const STORAGE_KEY_PREFIX = "rank-cache-";

function storageKey(provider: MusicProvider) {
  return `${STORAGE_KEY_PREFIX}${provider}`;
}

function loadCache(provider: MusicProvider): RankListResult[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(provider));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RankListResult[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function saveCache(provider: MusicProvider, ranks: RankListResult[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(provider), JSON.stringify(ranks));
  } catch {}
}

function clearCache(provider: MusicProvider) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(storageKey(provider));
  } catch {}
}

interface RankState {
  /** 按音源缓存的排行榜数据 */
  ranks: Record<MusicProvider, RankListResult[]>;
  loading: boolean;

  /** 设置某音源的排行榜数据（同时持久化） */
  setRanks: (provider: MusicProvider, ranks: RankListResult[]) => void;
  setLoading: (loading: boolean) => void;
  /** 清除某音源的缓存（刷新时调用） */
  clearRanks: (provider: MusicProvider) => void;
}

export const useRankStore = create<RankState>((set) => ({
  ranks: {
    netease: loadCache("netease"),
    qq: loadCache("qq"),
  },
  loading: false,

  setRanks: (provider, ranks) => {
    saveCache(provider, ranks);
    set((state) => ({
      ranks: { ...state.ranks, [provider]: ranks },
    }));
  },

  setLoading: (loading) => set({ loading }),

  clearRanks: (provider) => {
    clearCache(provider);
    set((state) => ({
      ranks: { ...state.ranks, [provider]: [] },
    }));
  },
}));
