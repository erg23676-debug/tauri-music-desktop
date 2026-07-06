"use client";

import { useEffect } from "react";
import { DesktopLyricsView } from "@/features/desktop-lyrics/components";
import { useDesktopLyricsStore } from "@/stores/desktop-lyrics";
import { setDesktopLyricsAlwaysOnTop, setDesktopLyricsPin } from "@/lib/tauri/desktop-lyrics";

/**
 * 桌面歌词窗口页面 /desktop-lyrics
 *
 * 由 Rust 端 `WebviewUrl::App("desktop-lyrics")` 加载。独立于 (main) 分组，
 * 不套 MainLayout 外壳（无顶栏 / 无播放栏 / 无粒子背景），整窗仅渲染歌词视图。
 *
 * 透明窗口要求 html/body/根容器都透明：此处挂载时强制清掉主题可能写入的背景色，
 * 卸载时恢复，避免影响主窗。
 *
 * 窗口可见期间，按 store 中持久化的「置顶 / 穿透」配置同步一次到 Rust 端，
 * 保证外观设置即使在本窗口打开后改动也生效。
 */
export default function DesktopLyricsPage() {
  const alwaysOnTop = useDesktopLyricsStore((s) => s.alwaysOnTop);
  const pinned = useDesktopLyricsStore((s) => s.pinned);

  // 强制透明背景
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.background;
    const prevBody = body.style.background;
    html.style.background = "transparent";
    body.style.background = "transparent";
    return () => {
      html.style.background = prevHtml;
      body.style.background = prevBody;
    };
  }, []);

  // 同步置顶 / 穿透到 Rust 窗口
  useEffect(() => {
    setDesktopLyricsAlwaysOnTop(alwaysOnTop).catch(() => {});
  }, [alwaysOnTop]);

  useEffect(() => {
    setDesktopLyricsPin(pinned).catch(() => {});
  }, [pinned]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-transparent">
      <DesktopLyricsView />
    </div>
  );
}
