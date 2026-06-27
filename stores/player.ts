// 全局播放器状态（Zustand）。
// 播放状态需要跨页面共享（任意页面都能控制/读取当前播放），所以放全局 stores/，
// 而不是放在某个页面或组件内部。组件里这样用：
//   const { current, isPlaying, play } = usePlayerStore();
import { create } from "zustand";
import type { Track } from "@/features/player/types";

interface PlayerState {
  /** 当前播放的曲目 */
  current: Track | null;
  /** 播放队列 */
  queue: Track[];
  isPlaying: boolean;

  play: (track: Track) => void;
  pause: () => void;
  toggle: () => void;
  setQueue: (tracks: Track[]) => void;
}

export const usePlayerStore = create<PlayerState>((set) => ({
  current: null,
  queue: [],
  isPlaying: false,

  play: (track) => set({ current: track, isPlaying: true }),
  pause: () => set({ isPlaying: false }),
  toggle: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setQueue: (queue) => set({ queue }),
}));
