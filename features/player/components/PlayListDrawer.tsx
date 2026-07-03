"use client";

import { useState, useEffect } from "react";
import { usePlayerStore } from "@/stores/player";
import { Play, X } from "lucide-react";
import { LiquidGlass } from "@/components/ui/LiquidGlass";
import { getCoverUrl } from "@/config/env";
import type { Track } from "../types";

/** 格式化时长（毫秒） */
function formatDuration(ms?: number): string {
  if (!ms) return "00:00";
  const seconds = Math.floor(ms / 1000);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

interface PlayListDrawerProps {
  /** 是否显示抽屉 */
  isOpen: boolean;
  /** 关闭抽屉 */
  onClose: () => void;
}

/**
 * 播放列表抽屉组件
 * 显示当前播放队列，支持点击播放
 */
export function PlayListDrawer({ isOpen, onClose }: PlayListDrawerProps) {
  const { current, queue, isPlaying, play, removeFromQueue, clearQueue } =
    usePlayerStore();
  const [shouldRender, setShouldRender] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsAnimating(true);
        });
      });
    } else {
      setIsAnimating(false);
      const timer = setTimeout(() => {
        setShouldRender(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // 点击外部关闭
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // 排除抽屉本身和打开按钮
      if (!target.closest('[data-playlist-drawer]') && !target.closest('[data-playlist-trigger]')) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  /** 播放歌曲 */
  const handlePlay = (track: Track) => {
    play(track);
  };

  if (!shouldRender) return null;

  return (
    <div
      data-playlist-drawer
      className={`fixed right-6 top-1/2 -translate-y-1/2 z-[70] w-96 h-[65vh] flex flex-col overflow-hidden transition-transform duration-300 ease-out ${
        isAnimating
          ? "translate-x-0"
          : "translate-x-[110%]"
      }`}
    >
      <LiquidGlass borderRadius={12} className="h-full overflow-hidden">
        <div className="flex h-full flex-col">
          {/* 头部 */}
          <div className="flex flex-none items-center justify-between px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              播放列表
              <span className="ml-2 text-xs text-muted-foreground">
                ({queue.length} 首)
              </span>
            </h2>
            {queue.length > 0 && (
              <button
                type="button"
                onClick={clearQueue}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                清空
              </button>
            )}
          </div>

          {/* 歌曲列表 */}
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {queue.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <p className="text-sm">播放列表为空</p>
              <p className="text-xs mt-1">搜索并播放歌曲后会自动添加到列表</p>
            </div>
          ) : (
            <div>
              {queue.map((track, index) => {
                const isCurrent = current?.id === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => handlePlay(track)}
                    className={`flex items-center gap-3 px-2 py-2.5 cursor-pointer transition-colors rounded-lg ${
                      isCurrent
                        ? "bg-primary/10 text-primary"
                        : "hover:bg-muted/50 text-foreground"
                    }`}
                  >
                    {/* 序号/播放状态 */}
                    <div className="w-4 text-center flex-shrink-0">
                      {isCurrent && isPlaying ? (
                        <div className="flex items-end justify-center gap-0.5 h-4">
                          <div className="h-2 w-0.5 animate-pulse rounded-full bg-primary" />
                          <div
                            className="h-3 w-0.5 animate-pulse rounded-full bg-primary"
                            style={{ animationDelay: "0.2s" }}
                          />
                          <div
                            className="h-2 w-0.5 animate-pulse rounded-full bg-primary"
                            style={{ animationDelay: "0.4s" }}
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {index + 1}
                        </span>
                      )}
                    </div>

                    {/* 封面 */}
                    <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded bg-muted">
                      {track.cover ? (
                        <img
                          src={getCoverUrl(track.cover)}
                          alt={track.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <Play className="h-4 w-4" />
                        </div>
                      )}
                    </div>

                    {/* 歌曲信息 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium">
                          {track.title}
                        </p>
                        {track.provider && (
                          <span
                            className={`flex-shrink-0 rounded-full px-1.5 text-[10px] ${
                              track.provider === "qq"
                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                            }`}
                          >
                            {track.provider === "qq" ? "QQ音乐" : "网易云"}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {track.artist}
                      </p>
                    </div>

                    {/* 时长/删除按钮 - hover 时互斥显示 */}
                    <div className="flex-shrink-0 group">
                      <span className="text-xs text-muted-foreground group-hover:hidden">
                        {formatDuration(track.duration)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromQueue(track.id);
                        }}
                        className="hidden cursor-pointer group-hover:flex items-center justify-end p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </div>
      </LiquidGlass>
    </div>
  );
}
