"use client";

import { useEffect } from "react";
import { useThemeStore } from "@/stores/theme";

/**
 * 把主题状态应用到 <html>：
 * - mode 解析为是否 dark（system 时读系统 prefers-color-scheme），toggle .dark 类
 * - accent 写到 data-accent 属性
 * - mode === "system" 时监听系统明暗变化，自动跟随
 * 不渲染额外 DOM，仅透传 children。
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const mode = useThemeStore((s) => s.mode);
  const accent = useThemeStore((s) => s.accent);

  useEffect(() => {
    const root = document.documentElement;

    const apply = () => {
      let isDark = mode === "dark";
      if (mode === "system") {
        try {
          isDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? false;
        } catch {
          isDark = false;
        }
      }
      root.classList.toggle("dark", isDark);
      root.dataset.accent = accent;
    };

    apply();

    // 仅在跟随系统时，响应系统明暗切换
    if (mode === "system") {
      try {
        const mql = window.matchMedia("(prefers-color-scheme: dark)");
        mql.addEventListener("change", apply);
        return () => mql.removeEventListener("change", apply);
      } catch {
        // matchMedia not supported
      }
    }
  }, [mode, accent]);

  return <>{children}</>;
}
