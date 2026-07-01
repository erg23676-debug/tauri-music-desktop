"use client";

import { useState, useEffect, useCallback } from "react";
import { usePlayerStore } from "@/stores/player";
import { getLyrics, type LyricLine } from "@/lib/tauri/commands";

/**
 * 歌词同步 hook
 * 管理歌词数据、当前歌词行、歌词搜索等
 */
export function useLyrics() {
  const { current } = usePlayerStore();
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [currentLineIndex, setCurrentLineIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 加载歌词
  const loadLyrics = useCallback(async (provider: string, platformId: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const lyricsData = await getLyrics(provider, platformId);
      console.log("[lyrics] 接收到歌词数据:", JSON.stringify(lyricsData, null, 2));
      setLyrics(lyricsData);
    } catch (err) {
      setError("加载歌词失败");
      console.error("加载歌词失败:", err);
      // 如果加载失败，使用空数组
      setLyrics([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 当歌曲变化时加载歌词
  useEffect(() => {
    if (current && current.provider && current.platformId) {
      loadLyrics(current.provider, current.platformId);
      setCurrentLineIndex(0);
    } else {
      setLyrics([]);
      setCurrentLineIndex(0);
    }
  }, [current, loadLyrics]);

  // 根据当前播放时间更新歌词行
  const updateCurrentLine = useCallback(
    (currentTime: number) => {
      if (lyrics.length === 0) return;

      let newIndex = 0;
      for (let i = lyrics.length - 1; i >= 0; i--) {
        if (currentTime >= lyrics[i].time) {
          newIndex = i;
          break;
        }
      }

      setCurrentLineIndex(newIndex);
    },
    [lyrics]
  );

  // 获取当前歌词行
  const currentLine = lyrics[currentLineIndex] || null;

  // 获取下一行歌词
  const nextLine = lyrics[currentLineIndex + 1] || null;

  // 是否有歌词
  const hasLyrics = lyrics.length > 0;

  // 歌词总行数
  const totalLines = lyrics.length;

  return {
    // 状态
    lyrics,
    currentLineIndex,
    currentLine,
    nextLine,
    isLoading,
    error,
    hasLyrics,
    totalLines,

    // 操作
    loadLyrics,
    updateCurrentLine,
  };
}