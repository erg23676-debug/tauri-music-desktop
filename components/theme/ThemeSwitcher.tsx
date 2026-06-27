"use client";

import { ACCENTS, type ThemeMode } from "@/config/theme";
import { useThemeStore } from "@/stores/theme";

const MODES: { key: ThemeMode; label: string }[] = [
  { key: "light", label: "明" },
  { key: "dark", label: "暗" },
  { key: "system", label: "系统" },
];

/**
 * 主题切换控件：上排选明暗模式，下排选配色。读写 useThemeStore。
 * 用语义 token 工具类着色，不写死颜色。
 */
export function ThemeSwitcher() {
  const { mode, accent, setMode, setAccent } = useThemeStore();

  return (
    <div className="flex items-center gap-2">
      {/* 明暗模式：分段按钮 */}
      <div className="flex overflow-hidden rounded-md border border-border">
        {MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMode(m.key)}
            className={`px-2 py-1 text-xs transition-colors ${
              mode === m.key
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* 配色：色块 */}
      <div className="flex items-center gap-1">
        {ACCENTS.map((a) => (
          <button
            key={a.key}
            type="button"
            title={a.label}
            onClick={() => setAccent(a.key)}
            style={{ backgroundColor: a.swatch }}
            className={`h-4 w-4 rounded-full transition-transform hover:scale-110 ${
              accent === a.key ? "ring-2 ring-ring ring-offset-1" : ""
            }`}
          />
        ))}
      </div>
    </div>
  );
}
