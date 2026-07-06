"use client";

import { Pin, PinOff, Eye, EyeOff, MonitorSpeaker } from "lucide-react";
import { useDesktopLyricsStore } from "@/stores/desktop-lyrics";

/**
 * 桌面歌词设置区：开关 + 置顶 + 鼠标穿透 + 文字颜色 + 字号 + 不透明度。
 * 所有操作直接写 useDesktopLyricsStore，store 内部联动 Rust 窗口与持久化。
 */
export function DesktopLyricsSection() {
  const {
    enabled,
    alwaysOnTop,
    pinned,
    fontColor,
    fontSize,
    toggle,
    setAlwaysOnTop,
    setPinned,
    setFontColor,
    setFontSize,
  } = useDesktopLyricsStore();

  return (
    <div className="space-y-3">
      {/* 总开关 */}
      <div className="flex items-center gap-3 rounded-lg border border-border bg-card/50 p-3">
        <div className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-primary/15 text-lg">
          <MonitorSpeaker className="h-5 w-5 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-foreground">
            桌面歌词
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {enabled ? "已开启，独立悬浮窗显示歌词" : "关闭中"}
          </div>
        </div>
        <button
          type="button"
          onClick={toggle}
          className={`flex flex-none items-center gap-1 rounded-md px-3 py-1.5 text-sm transition-colors ${
            enabled
              ? "bg-destructive/10 text-destructive hover:bg-destructive/20"
              : "bg-primary text-primary-foreground hover:bg-primary/90"
          }`}
        >
          {enabled ? "关闭" : "开启"}
        </button>
      </div>

      {/* 置顶 + 穿透 */}
      <div className="flex items-center gap-3 rounded-lg border border-border bg-card/50 p-3">
        <button
          type="button"
          onClick={() => setAlwaysOnTop(!alwaysOnTop)}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm transition-colors ${
            alwaysOnTop
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          <Eye className="h-4 w-4" />
          {alwaysOnTop ? "总在最前" : "可被遮挡"}
        </button>
        <button
          type="button"
          onClick={() => setPinned(!pinned)}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm transition-colors ${
            pinned
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          {pinned ? <Pin className="h-4 w-4" /> : <PinOff className="h-4 w-4" />}
          {pinned ? "已锁定穿透" : "可点击"}
        </button>
      </div>

      {/* 文字颜色 */}
      <div className="flex items-center gap-3 rounded-lg border border-border bg-card/50 p-3">
        <div className="flex-1">
          <div className="text-sm font-medium text-foreground">文字颜色</div>
          <div className="text-xs text-muted-foreground">
            当前：{fontColor}
          </div>
        </div>
        <input
          type="color"
          value={fontColor}
          onChange={(e) => setFontColor(e.target.value)}
          className="h-9 w-14 flex-none cursor-pointer rounded-md border border-border bg-transparent p-0.5"
          aria-label="歌词文字颜色"
        />
      </div>

      {/* 字号 */}
      <div className="rounded-lg border border-border bg-card/50 p-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">字号</span>
          <span className="text-xs text-muted-foreground">{fontSize}px</span>
        </div>
        <input
          type="range"
          min={12}
          max={64}
          step={1}
          value={fontSize}
          onChange={(e) => setFontSize(Number(e.target.value))}
          className="mt-2 w-full accent-primary"
          aria-label="歌词字号"
        />
      </div>

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <EyeOff className="h-3 w-3" />
        锁定穿透后鼠标点击将直接穿过歌词窗口；拖动窗口请先取消穿透。
      </p>
    </div>
  );
}
