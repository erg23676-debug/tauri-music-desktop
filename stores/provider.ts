// 当前音源（网易云 / QQ）全局状态（Zustand）。
// 决定前端调用接口时取哪个平台的数据（如 searchSongs 的 provider 参数）。
// 持久化到 localStorage，跨页面共享。
import { create } from "zustand";
import { type MusicProvider } from "@/lib/tauri/commands";

const STORAGE_KEY = "active-provider";
const DEFAULT_PROVIDER: MusicProvider = "netease";

function loadCache(): MusicProvider {
  if (typeof window === "undefined") return DEFAULT_PROVIDER;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "qq" || raw === "netease") return raw;
  } catch {}
  return DEFAULT_PROVIDER;
}

interface ProviderState {
  /** 当前选中的音源 */
  provider: MusicProvider;
  /** 切换音源并持久化 */
  setProvider: (p: MusicProvider) => void;
}

export const useProviderStore = create<ProviderState>((set) => ({
  provider: loadCache(),
  setProvider: (p) => {
    try {
      localStorage.setItem(STORAGE_KEY, p);
    } catch {}
    set({ provider: p });
  },
}));
