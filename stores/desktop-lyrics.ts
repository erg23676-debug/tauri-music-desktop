import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  openDesktopLyrics,
  closeDesktopLyrics,
  setDesktopLyricsAlwaysOnTop,
  setDesktopLyricsPin,
  isTauri,
} from "@/lib/tauri/desktop-lyrics";

/** 桌面歌词外观与开关配置，持久化到 localStorage；窗口可见性由 enabled 控制（联动 Rust 窗口） */
interface DesktopLyricsState {
  /** 是否开启桌面歌词窗口 */
  enabled: boolean;
  /** 是否总在最前 */
  alwaysOnTop: boolean;
  /** 是否锁定鼠标穿透 */
  pinned: boolean;
  /** 歌词文字颜色 */
  fontColor: string;
  /** 歌词字号（px） */
  fontSize: number;

  /** 开关桌面歌词（联动 Rust 窗口的创建/关闭） */
  toggle: () => void;
  /** 显式开启 */
  open: () => void;
  /** 显式关闭 */
  close: () => void;
  /** 内部同步：窗口被外部关闭时仅更新状态，不再调用 Rust 关闭 */
  syncClosed: () => void;
  setAlwaysOnTop: (v: boolean) => void;
  setPinned: (v: boolean) => void;
  setFontColor: (v: string) => void;
  setFontSize: (v: number) => void;
}

export const useDesktopLyricsStore = create<DesktopLyricsState>()(
  persist(
    (set, get) => ({
      enabled: false,
      alwaysOnTop: true,
      pinned: false,
  fontColor: "#ffffff",
  fontSize: 28,

  toggle: () => (get().enabled ? get().close() : get().open()),
      open: () => {
        set({ enabled: true });
        if (isTauri) {
          openDesktopLyrics().catch((e) =>
            console.error("[desktop-lyrics] 打开失败:", e),
          );
        }
      },
      close: () => {
        set({ enabled: false });
        if (isTauri) {
          closeDesktopLyrics().catch((e) =>
            console.error("[desktop-lyrics] 关闭失败:", e),
          );
        }
      },
      syncClosed: () => set({ enabled: false }),

      setAlwaysOnTop: (v) => {
        set({ alwaysOnTop: v });
        if (get().enabled && isTauri) {
          setDesktopLyricsAlwaysOnTop(v).catch(() => {});
        }
      },
      setPinned: (v) => {
        set({ pinned: v });
        if (get().enabled && isTauri) {
          setDesktopLyricsPin(v).catch(() => {});
        }
      },
      setFontColor: (fontColor) => set({ fontColor }),
      setFontSize: (fontSize) => set({ fontSize }),
    }),
    {
      name: "taurimusic:desktop-lyrics",
      // 只持久化外观配置，enabled 每次启动默认关闭（窗口需要手动打开）
      partialize: (s) => ({
        alwaysOnTop: s.alwaysOnTop,
        pinned: s.pinned,
        fontColor: s.fontColor,
        fontSize: s.fontSize,
      }),
    },
  ),
);
