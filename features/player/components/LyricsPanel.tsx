"use client";

import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/stores/player";
import { useLyrics } from "@/features/player/hooks/useLyrics";

interface LyricsPanelProps {
  visible: boolean;
}

/**
 * 歌词面板组件
 * 在沉浸式视图右侧显示歌词
 */
export function LyricsPanel({ visible }: LyricsPanelProps) {
  const { currentTime, isPlaying } = usePlayerStore();
  const { lyrics, currentLineIndex, updateCurrentLine } = useLyrics();
  const containerRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);

  // 更新当前歌词行
  useEffect(() => {
    if (visible && isPlaying) {
      updateCurrentLine(currentTime);
    }
  }, [visible, currentTime, isPlaying, updateCurrentLine]);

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
    <div className="absolute right-0 top-10 bottom-0 w-96 flex flex-col pointer-events-auto z-10 select-none">
      {/* 歌词容器 */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto px-6 py-10"
        style={{
          maskImage: "linear-gradient(transparent, black 10%, black 90%, transparent)",
          WebkitMaskImage: "linear-gradient(transparent, black 10%, black 90%, transparent)",
        }}
      >
        {lyrics.length > 0 ? (
          <div className="space-y-4">
            {lyrics.map((line, index) => (
              <div
                key={index}
                ref={index === currentLineIndex ? activeLineRef : null}
                className={`text-center transition-all duration-500 cursor-pointer ${
                  index === currentLineIndex
                    ? "text-white text-xl font-semibold"
                    : index < currentLineIndex
                      ? "text-white/40 text-base"
                      : "text-white/60 text-base"
                }`}
              >
                {line.text}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="text-white/30 text-sm">暂无歌词</p>
          </div>
        )}
      </div>
    </div>
  );
}
