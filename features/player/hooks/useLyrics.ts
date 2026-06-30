"use client";

import { useState, useEffect, useCallback } from "react";
import { usePlayerStore } from "@/stores/player";

// 歌词行接口
interface LyricLine {
  time: number;
  text: string;
}

// 模拟歌词数据（实际项目中应该从API获取）
const mockLyrics: LyricLine[] = [
  { time: 0, text: "♪ 前奏 ♪" },
  { time: 10, text: "在这寂静的夜晚" },
  { time: 15, text: "星光洒满窗台" },
  { time: 20, text: "回忆像潮水般涌来" },
  { time: 25, text: "淹没了我的思绪" },
  { time: 30, text: "你是否也在仰望" },
  { time: 35, text: "同一片星空" },
  { time: 40, text: "感受着这份思念" },
  { time: 45, text: "穿越时空的距离" },
  { time: 50, text: "♪ 间奏 ♪" },
  { time: 60, text: "如果时光可以倒流" },
  { time: 65, text: "我想回到那个夏天" },
  { time: 70, text: "重新感受那份温暖" },
  { time: 75, text: "在你身边的每一天" },
  { time: 80, text: "虽然我们已远隔千里" },
  { time: 85, text: "但这份情感从未改变" },
  { time: 90, text: "就像这永恒的星光" },
  { time: 95, text: "照亮我们前行的路" },
  { time: 100, text: "♪ 尾奏 ♪" },
];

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
  const loadLyrics = useCallback(async (trackId: string) => {
    setIsLoading(true);
    setError(null);

    try {
      // 模拟API调用延迟
      await new Promise((resolve) => setTimeout(resolve, 500));

      // 实际项目中应该从API获取歌词
      // const response = await fetch(`/api/lyrics/${trackId}`);
      // const data = await response.json();
      // setLyrics(data.lyrics);

      // 使用模拟数据
      setLyrics(mockLyrics);
    } catch (err) {
      setError("加载歌词失败");
      console.error("加载歌词失败:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 当歌曲变化时加载歌词
  useEffect(() => {
    if (current) {
      loadLyrics(current.id);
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

      if (newIndex !== currentLineIndex) {
        setCurrentLineIndex(newIndex);
      }
    },
    [lyrics, currentLineIndex]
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