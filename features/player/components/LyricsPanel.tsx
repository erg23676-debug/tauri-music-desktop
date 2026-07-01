"use client";

import { useEffect, useRef, useMemo, useCallback } from "react";
import { usePlayerStore } from "@/stores/player";
import { useLyrics } from "@/features/player/hooks/useLyrics";
import type { LyricLine, LyricWord } from "@/lib/tauri/commands";

interface LyricsPanelProps {
  visible: boolean;
}

/**
 * 计算歌词行的高亮进度（参考 Mineradio 实现）
 * 返回 0-1 之间的进度值
 */
function getLyricLineProgress(
  line: LyricLine,
  nextLine: LyricLine | undefined,
  currentTime: number
): number {
  if (!line) return 0;

  const words = line.words || [];
  const now = currentTime + (words.length > 0 ? 0.030 : 0.020);

  // 有逐字数据时，使用逐字计算
  if (words.length > 0 && line.char_count > 0) {
    let lastP = 0;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const ws = w.t;
      const we = w.t + Math.max(0.08, w.d || 0.24);

      if (now < ws) return lastP;

      let local = now >= we ? 1 : (now - ws) / Math.max(0.08, we - ws);
      local = Math.max(0, Math.min(1, local));
      const p = (w.c0 + (w.c1 - w.c0) * local) / line.char_count;

      lastP = Math.max(lastP, p);

      if (now < we) return lastP;
    }
    return 1;
  }

  // 没有逐字数据时，使用均匀分配
  // 计算下一行的开始时间
  const nextT = nextLine && nextLine.t > line.t
    ? nextLine.t
    : line.time + (line.duration || 4.8);

  // 计算当前行的持续时间（最小 0.75 秒）
  const span = Math.max(0.75, nextT - line.time);

  // 计算进度（0-1）
  const prog = Math.max(0, Math.min(1, (now - line.time) / span));

  // 使用 easeInOutCubic 函数，使动画更平滑
  // 开始时慢，中间快，结束时慢
  return prog < 0.5
    ? 4 * prog * prog * prog
    : 1 - Math.pow(-2 * prog + 2, 3) / 2;
}

/**
 * 计算每个字的高亮状态
 * 返回一个数组，表示每个字是否应该高亮
 */
function getWordHighlightStates(
  line: LyricLine,
  nextLine: LyricLine | undefined,
  currentTime: number
): { active: boolean; duration: number }[] {
  const text = line.text;
  const words = line.words || [];

  // 获取整体进度
  const progress = getLyricLineProgress(line, nextLine, currentTime);

  // 根据进度计算每个字的状态
  const states: { active: boolean; duration: number }[] = [];

  if (words.length > 0) {
    // 有逐字数据时，根据每个字的时间计算
    for (let charIndex = 0; charIndex < text.length; charIndex++) {
      const charByteStart = new TextEncoder().encode(text.slice(0, charIndex)).length;
      const charByteEnd = new TextEncoder().encode(text.slice(0, charIndex + 1)).length;

      let isActive = false;
      let duration = 0.3;

      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (charByteStart >= w.c0 && charByteEnd <= w.c1) {
          duration = w.d;
          isActive = progress >= w.c0 / line.char_count;
          break;
        }
      }

      states.push({ active: isActive, duration });
    }
  } else {
    // 没有逐字数据时，根据进度逐字高亮
    const lineDuration = line.duration || 5.0;
    const charDuration = lineDuration / text.length; // 每个字的持续时间

    // 计算当前应该高亮到第几个字
    const elapsed = (currentTime + 0.020) - line.time;
    const currentCharIndex = Math.floor(elapsed / charDuration);

    for (let i = 0; i < text.length; i++) {
      // 已经唱完的字：完全高亮
      // 正在唱的字：激活（CSS transition 会平滑过渡）
      // 还没唱的字：未高亮
      states.push({
        active: i <= currentCharIndex,
        duration: charDuration,
      });
    }
  }

  return states;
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

  // 更新当前歌词行（无论是否播放都更新，支持拖动进度条）
  useEffect(() => {
    if (visible) {
      updateCurrentLine(currentTime);

      // 调试日志：每秒输出一次
      if (Math.random() < 0.1) {
        const currentLine = lyrics[currentLineIndex];
        if (currentLine) {
          const nextLine = lyrics[currentLineIndex + 1];
          const progress = getLyricLineProgress(currentLine, nextLine, currentTime);
          const wordStates = getWordHighlightStates(currentLine, nextLine, currentTime);
          const activeCount = wordStates.filter(s => s.active).length;
          const hasWords = currentLine.words && currentLine.words.length > 0;

          console.log('[lyrics] 高亮状态:', {
            currentTime: currentTime.toFixed(3),
            lineTime: currentLine.time.toFixed(2),
            lineText: currentLine.text,
            hasWords,
            progress: progress.toFixed(3),
            activeCount,
            totalWords: wordStates.length,
            duration: currentLine.duration?.toFixed(2) || '无',
          });
        }
      }
    }
  }, [visible, currentTime, updateCurrentLine, lyrics, currentLineIndex]);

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
      {/* 歌词样式 */}
      <style>{`
        .lyrics-line {
          display: inline-flex;
          flex-wrap: wrap;
          justify-content: center;
        }
        .lyrics-word-box {
          position: relative;
          display: inline-block;
          color: rgba(255, 255, 255, 0.25);
          user-select: none;
        }
        .lyrics-word-box::after {
          content: attr(data-word);
          position: absolute;
          top: 0;
          left: 0;
          color: white;
          overflow: hidden;
          width: 0%;
          white-space: nowrap;
          transition: width var(--duration, 0.3s) linear;
        }
        .lyrics-word-box.active::after {
          width: 100%;
        }
      `}</style>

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
            {lyrics.map((line, index) => {
              const isCurrentLine = index === currentLineIndex;
              const nextLine = lyrics[index + 1];
              const wordStates = isCurrentLine
                ? getWordHighlightStates(line, nextLine, currentTime)
                : [];

              // 调试日志：当前行
              if (isCurrentLine && Math.random() < 0.1) {
                const activeCount = wordStates.filter(s => s.active).length;
                console.log('[lyrics] 渲染当前行:', {
                  text: line.text,
                  activeCount,
                  totalWords: wordStates.length,
                });
              }

              return (
                <div
                  key={index}
                  ref={isCurrentLine ? activeLineRef : null}
                  className={`text-center transition-all duration-300 cursor-pointer ${
                    isCurrentLine
                      ? "text-xl font-semibold"
                      : index < currentLineIndex
                        ? "text-white/40 text-base"
                        : "text-white/60 text-base"
                  }`}
                >
                  {isCurrentLine ? (
                    // 逐字渲染：使用 CSS ::after 实现高亮
                    <span className="lyrics-line">
                      {line.text.split('').map((char, charIndex) => {
                        const state = wordStates[charIndex] || { active: false, duration: 0.3 };
                        return (
                          <span
                            key={charIndex}
                            className={`lyrics-word-box ${state.active ? 'active' : ''}`}
                            data-word={char}
                            style={{
                              '--duration': `${state.duration}s`,
                            } as React.CSSProperties}
                          >
                            {char}
                          </span>
                        );
                      })}
                    </span>
                  ) : (
                    line.text
                  )}
                </div>
              );
            })}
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
