"use client";

import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/stores/player";
import { useLyrics } from "@/features/player/hooks/useLyrics";
import { X } from "lucide-react";

interface LyricsViewProps {
  /** 是否显示 */
  visible: boolean;
  /** 关闭回调 */
  onClose: () => void;
}

/**
 * 歌词显示页面
 * 全屏显示歌词，支持同步滚动
 */
export function LyricsView({ visible, onClose }: LyricsViewProps) {
  const { current, currentTime, isPlaying } = usePlayerStore();
  const { lyrics, currentLineIndex, hasLyrics, updateCurrentLine } =
    useLyrics();
  const containerRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);

  // 更新当前歌词行
  useEffect(() => {
    if (isPlaying) {
      updateCurrentLine(currentTime);
    }
  }, [currentTime, isPlaying, updateCurrentLine]);

  // 自动滚动到当前行
  useEffect(() => {
    if (activeLineRef.current && containerRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [currentLineIndex]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black/80 backdrop-blur-xl">
      {/* 关闭按钮 */}
      <button
        onClick={onClose}
        className="absolute top-6 right-6 p-3 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
      >
        <X className="w-6 h-6 text-white" />
      </button>

      {/* 歌曲信息 */}
      {current && (
        <div className="absolute top-6 left-6 flex items-center gap-4">
          {current.cover && (
            <img
              src={current.cover}
              alt={current.title}
              className="w-12 h-12 rounded-lg object-cover"
            />
          )}
          <div>
            <h2 className="text-white font-medium">{current.title}</h2>
            <p className="text-white/60 text-sm">{current.artist}</p>
          </div>
        </div>
      )}

      {/* 歌词内容 */}
      <div
        ref={containerRef}
        className="flex-1 w-full max-w-2xl overflow-y-auto px-8 py-20"
        style={{
          maskImage:
            "linear-gradient(transparent, black 15%, black 85%, transparent)",
          WebkitMaskImage:
            "linear-gradient(transparent, black 15%, black 85%, transparent)",
        }}
      >
        {hasLyrics ? (
          <div className="space-y-6">
            {lyrics.map((line, index) => (
              <div
                key={index}
                ref={index === currentLineIndex ? activeLineRef : null}
                className={`text-center transition-all duration-500 ${
                  index === currentLineIndex
                    ? "text-white text-2xl font-bold scale-110"
                    : index < currentLineIndex
                      ? "text-white/30 text-lg"
                      : "text-white/50 text-lg"
                }`}
              >
                {line.text}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="text-white/50 text-lg">暂无歌词</p>
          </div>
        )}
      </div>
    </div>
  );
}
