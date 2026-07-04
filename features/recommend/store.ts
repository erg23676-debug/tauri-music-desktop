// 推荐模块本地状态（Zustand）。
// 缓存 recommendHome 返回的板块列表，供首页与二级详情页共享。
// 二级页 /recommend/[kind] 通过 kind 从缓存中取出对应板块的歌曲，避免重复请求。
import { create } from "zustand";
import type { RecommendSection } from "@/lib/tauri/commands";

interface RecommendState {
  /** 最近一次拉取的板块列表 */
  sections: RecommendSection[];
  /** 缓存板块列表 */
  setSections: (s: RecommendSection[]) => void;
  /** 按 kind 取出板块 */
  getSection: (kind: string) => RecommendSection | undefined;
}

export const useRecommendStore = create<RecommendState>((set, get) => ({
  sections: [],
  setSections: (sections) => set({ sections }),
  getSection: (kind) => get().sections.find((s) => s.kind === kind),
}));
