// 主题状态（Zustand + persist）。持久化 { mode, accent } 到 localStorage。
// 仅存"用户的选择"，不存"解析后的明暗结果"——system 的解析在 ThemeProvider 里做。
import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  DEFAULT_ACCENT,
  DEFAULT_MODE,
  THEME_STORAGE_KEY,
  type ThemeAccent,
  type ThemeMode,
} from "@/config/theme";

interface ThemeState {
  mode: ThemeMode;
  accent: ThemeAccent;
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: ThemeAccent) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: DEFAULT_MODE,
      accent: DEFAULT_ACCENT,
      setMode: (mode) => set({ mode }),
      setAccent: (accent) => set({ accent }),
    }),
    { name: THEME_STORAGE_KEY },
  ),
);
