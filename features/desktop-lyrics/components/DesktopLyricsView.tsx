"use client";

import { useCallback } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useDesktopLyricsClock } from "@/features/desktop-lyrics/hooks";
import { useDesktopLyricsStore } from "@/stores/desktop-lyrics";

/**
 * 桌面歌词视图（三行：上一句 / 当前句 / 下一句）。
 *
 * - 背景纯透明（窗口透明由 Rust `.transparent(true)` 保证，前端不再铺底色、不再叠不透明度）
 * - 外观（颜色 / 字号）读 useDesktopLyricsStore，可被主窗设置页实时调整
 * - 拖动窗口：鼠标在视图任意位置按下即调用 Tauri startDragging 移动整窗
 *   （比 data-tauri-drag-region 更可靠，命中文字也能拖）
 * - 无歌词 / 未收轨时显示占位提示
 */
export function DesktopLyricsView() {
  const { track, hasLyrics, prevLine, currentLine, nextLine, isPlaying } =
    useDesktopLyricsClock();

  const fontColor = useDesktopLyricsStore((s) => s.fontColor);
  const fontSize = useDesktopLyricsStore((s) => s.fontSize);

  const subSize = Math.max(fontSize - 6, 12);

  // 鼠标按下即拖动整窗（左键；非 Tauri 环境静默失败）
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    getCurrentWindow()
      .startDragging()
      .catch(() => {});
  }, []);

  const shadow = "0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.85)";

  return (
    <div
      className="flex h-full w-full cursor-grab select-none flex-col items-center justify-center gap-1.5 px-8 active:cursor-grabbing"
      onMouseDown={handleMouseDown}
    >
      {/* 上一句：弱化 */}
      {hasLyrics && prevLine && prevLine.text ? (
        <div
          className="line-clamp-1 max-w-full text-center leading-snug"
          style={{ color: fontColor, fontSize: `${subSize}px`, opacity: 0.3, textShadow: shadow }}
        >
          {prevLine.text}
        </div>
      ) : (
        <div style={{ fontSize: `${subSize}px` }}>&nbsp;</div>
      )}

      {/* 当前句：高亮、加粗、强阴影 */}
      <div
        className="line-clamp-2 max-w-full text-center font-bold leading-tight"
        style={{ color: fontColor, fontSize: `${fontSize}px`, textShadow: shadow }}
      >
        {hasLyrics && currentLine ? (
          currentLine.text || "♪"
        ) : track ? (
          isPlaying ? (
            <span style={{ opacity: 0.7 }}>♪ 纯音乐或无歌词 ♪</span>
          ) : (
            <span style={{ opacity: 0.6 }}>
              {track.title} · {track.artist}
            </span>
          )
        ) : (
          <span style={{ opacity: 0.5, fontWeight: 500 }}>
            桌面歌词已就绪，主窗口播放歌曲后将显示歌词
          </span>
        )}
      </div>

      {/* 下一句：半透明 */}
      {hasLyrics && nextLine && nextLine.text ? (
        <div
          className="line-clamp-1 max-w-full text-center leading-snug"
          style={{ color: fontColor, fontSize: `${subSize}px`, opacity: 0.5, textShadow: shadow }}
        >
          {nextLine.text}
        </div>
      ) : (
        <div style={{ fontSize: `${subSize}px` }}>&nbsp;</div>
      )}
    </div>
  );
}
