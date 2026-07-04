// 全局播放器状态（Zustand）。
// 播放状态需要跨页面共享（任意页面都能控制/读取当前播放），所以放全局 stores/，
// 而不是放在某个页面或组件内部。组件里这样用：
//   const { current, isPlaying, play } = usePlayerStore();
import { create } from "zustand";
import type { Track } from "@/features/player/types";

/** 播放模式 */
export type PlayMode = "顺序播放" | "随机播放" | "单曲循环";

interface PlayerState {
  /** 当前播放的曲目 */
  current: Track | null;
  /** 播放队列 */
  queue: Track[];
  /** 播放历史 */
  history: Track[];
  isPlaying: boolean;
  /** 播放模式 */
  playMode: PlayMode;
  /** 音量 (0-100) */
  volume: number;
  /** 是否静音 */
  isMuted: boolean;
  /** 当前进度 (0-100) */
  progress: number;
  /** 缓冲进度 (0-100) */
  buffered: number;
  /** 当前播放时间（秒） */
  currentTime: number;
  /** 总时长（秒） */
  duration: number;
  /** 是否正在 seek */
  isSeeking: boolean;
  /** 是否需要重新播放 */
  needReplay: boolean;
  /** 是否显示歌词页面 */
  showLyrics: boolean;
  /** 是否正在过渡动画 */
  isTransitioning: boolean;
  /** 是否由手动点击播放触发（用于自动打开沉浸式视图） */
  manualPlayTriggered: boolean;

  play: (track: Track, isManual?: boolean) => void;
  pause: () => void;
  toggle: () => void;
  setQueue: (tracks: Track[]) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (trackId: string) => void;
  clearQueue: () => void;
  playNext: () => void;
  playPrevious: () => void;
  setPlayMode: (mode: PlayMode) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setProgress: (progress: number) => void;
  setBuffered: (buffered: number) => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  seekTo: (progress: number) => void;
  setIsSeeking: (isSeeking: boolean) => void;
  replay: () => void;
  setNeedReplay: (needReplay: boolean) => void;
  setShowLyrics: (showLyrics: boolean) => void;
  setIsTransitioning: (isTransitioning: boolean) => void;
  resetManualPlayTriggered: () => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  current: null,
  queue: [],
  history: [],
  isPlaying: false,
  playMode: "顺序播放",
  volume: 80,
  isMuted: false,
  progress: 0,
  buffered: 0,
  currentTime: 0,
  duration: 0,
  isSeeking: false,
  needReplay: false,
  showLyrics: false,
  isTransitioning: false,
  manualPlayTriggered: false,

  play: (track, isManual = true) => {
    const { current, history } = get();
    const newHistory = current ? [...history, current] : history;
    set({ current: track, isPlaying: true, history: newHistory, progress: 0, currentTime: 0, manualPlayTriggered: isManual });
  },
  pause: () => set({ isPlaying: false }),
  toggle: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setQueue: (queue) => set({ queue }),
  addToQueue: (track) => set((s) => ({ queue: [...s.queue, track] })),
  removeFromQueue: (trackId) =>
    set((s) => ({ queue: s.queue.filter((t) => t.id !== trackId) })),
  clearQueue: () => set({ queue: [] }),
  playNext: () => {
    const { current, queue, playMode } = get();
    if (!current || queue.length === 0) {
      // 队列为空，停止播放
      set({ isPlaying: false, progress: 0, currentTime: 0 });
      return;
    }

    const currentIndex = queue.findIndex((t) => t.id === current.id);

    if (playMode === "单曲循环") {
      // 单曲循环：重新播放当前歌曲
      get().replay();
      return;
    }

    let nextIndex: number;
    if (playMode === "随机播放") {
      // 随机播放：随机选择下一首（排除当前歌曲）
      do {
        nextIndex = Math.floor(Math.random() * queue.length);
      } while (nextIndex === currentIndex && queue.length > 1);
    } else {
      // 顺序播放：播放下一首，如果到末尾则播放第一首
      nextIndex = (currentIndex + 1) % queue.length;
    }

    const nextTrack = queue[nextIndex];
    if (nextTrack) {
      get().play(nextTrack, false);
    } else {
      set({ isPlaying: false, progress: 0, currentTime: 0 });
    }
  },
  playPrevious: () => {
    const { current, queue, playMode } = get();
    if (!current || queue.length === 0) return;

    const currentIndex = queue.findIndex((t) => t.id === current.id);

    if (playMode === "单曲循环") {
      // 单曲循环：重新播放当前歌曲
      get().replay();
      return;
    }

    let prevIndex: number;
    if (playMode === "随机播放") {
      // 随机播放：随机选择上一首（排除当前歌曲）
      do {
        prevIndex = Math.floor(Math.random() * queue.length);
      } while (prevIndex === currentIndex && queue.length > 1);
    } else {
      // 顺序播放：播放上一首，如果到开头则播放最后一首
      prevIndex = (currentIndex - 1 + queue.length) % queue.length;
    }

    const prevTrack = queue[prevIndex];
    if (prevTrack) {
      get().play(prevTrack, false);
    }
  },
  setPlayMode: (playMode) => set({ playMode }),
  replay: () => {
    set({ progress: 0, currentTime: 0, needReplay: true });
  },
  setNeedReplay: (needReplay) => set({ needReplay }),
  setVolume: (volume) => set({ volume, isMuted: volume === 0 }),
  toggleMute: () =>
    set((s) => ({
      isMuted: !s.isMuted,
      volume: s.isMuted ? (s.volume === 0 ? 80 : s.volume) : s.volume,
    })),
  setProgress: (progress) => set({ progress }),
  setBuffered: (buffered) => set({ buffered }),
  setCurrentTime: (currentTime) => set({ currentTime }),
  setDuration: (duration) => set({ duration }),
  seekTo: (progress) => {
    const { duration } = get();
    const currentTime = (progress / 100) * duration;
    set({ progress, currentTime, isSeeking: true });
    // 短暂延迟后重置 isSeeking
    setTimeout(() => set({ isSeeking: false }), 100);
  },
  setIsSeeking: (isSeeking) => set({ isSeeking }),
  setShowLyrics: (showLyrics) => set({ showLyrics }),
  setIsTransitioning: (isTransitioning) => set({ isTransitioning }),
  resetManualPlayTriggered: () => set({ manualPlayTriggered: false }),
}));
