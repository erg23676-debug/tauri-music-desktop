// 主题常量集中出口：类型、可选项、默认值、存储 key。
// store（stores/theme.ts）与防闪脚本（components/theme/ThemeScript.tsx）共用这里的常量。

/** 明暗模式：light/dark 为手动固定，system 跟随 macOS 系统外观 */
export type ThemeMode = "light" | "dark" | "system";

/** 配色（主题色），与明暗正交组合 */
export type ThemeAccent = "violet" | "blue" | "green" | "orange" | "rose";

/** 可选配色清单（含展示用中文名与色块），ThemeSwitcher 据此渲染 */
export const ACCENTS: { key: ThemeAccent; label: string; swatch: string }[] = [
  { key: "violet", label: "紫", swatch: "#6d4df2" },
  { key: "blue", label: "蓝", swatch: "#2563eb" },
  { key: "green", label: "绿", swatch: "#16a34a" },
  { key: "orange", label: "橙", swatch: "#ea580c" },
  { key: "rose", label: "玫红", swatch: "#e11d48" },
];

export const DEFAULT_MODE: ThemeMode = "system";
export const DEFAULT_ACCENT: ThemeAccent = "violet";

/** localStorage 持久化 key（store 与防闪脚本必须一致） */
export const THEME_STORAGE_KEY = "tauri-music-theme";
