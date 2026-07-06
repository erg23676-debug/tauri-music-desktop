"use client";

import { useEffect, useRef, useState } from "react";
import { getLyrics, type LyricLine } from "@/lib/tauri/commands";
import {
  onLyricsData,
  onLyricsTick,
  notifyLyricsReady,
  type DesktopLyricsTrackPayload,
  type DesktopLyricsTickPayload,
} from "@/lib/tauri/desktop-lyrics";

interface Track {
  title: string;
  artist: string;
  provider?: string;
  platformId?: string;
  cover?: string;
}

/**
 * 桌面歌词窗口侧的时钟与歌词同步 hook。
 *
 * - 监听主窗口下发的歌曲元数据（切歌），自行拉取歌词
 * - 监听主窗口下发的时间基准（切歌/播放暂停/拖动进度），本地用 RAF 推进时钟
 * - 只在「当前行索引」变化时触发重渲染，避免 60fps 全量渲染
 * - 挂载时上报就绪，请求主窗口补发当前数据
 */
export function useDesktopLyricsClock() {
  const [track, setTrack] = useState<Track | null>(null);
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [currentLineIndex, setCurrentLineIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);

  // 时间基准（主窗口下发）
  const baseRef = useRef<DesktopLyricsTickPayload>({
    baseTime: 0,
    at: Date.now(),
    playing: false,
  });
  // 歌词镜像，供 RAF 内部读取，避免依赖 state 触发重新订阅
  const lyricsRef = useRef<LyricLine[]>([]);
  const lastIdxRef = useRef(-1);
  const rafRef = useRef(0);

  useEffect(() => {
    lyricsRef.current = lyrics;
    // 歌词变化时重置当前行，等待下一帧 RAF 重新计算
    lastIdxRef.current = -1;
    setCurrentLineIndex(-1);
  }, [lyrics]);

  // 监听歌曲元数据：更新 track + 拉取歌词
  useEffect(() => {
    let cancelled = false;
    const un = onLyricsData(async (payload: DesktopLyricsTrackPayload) => {
      setTrack(payload);
      setLyrics([]);
      if (payload.provider && payload.platformId) {
        try {
          const data = await getLyrics(payload.provider, payload.platformId);
          if (!cancelled) setLyrics(data);
        } catch (e) {
          if (!cancelled) setLyrics([]);
          console.error("[desktop-lyrics] 加载歌词失败", e);
        }
      }
    });
    return () => {
      cancelled = true;
      un.then((fn) => fn());
    };
  }, []);

  // 监听时间基准
  useEffect(() => {
    const un = onLyricsTick((payload: DesktopLyricsTickPayload) => {
      baseRef.current = payload;
      setIsPlaying(payload.playing);
    });
    return () => {
      un.then((fn) => fn());
    };
  }, []);

  // 本地推进时钟，只在行号变化时 setState
  useEffect(() => {
    const step = () => {
      const { baseTime, at, playing } = baseRef.current;
      const t = playing ? baseTime + (Date.now() - at) / 1000 : baseTime;

      const ls = lyricsRef.current;
      let idx = -1;
      if (ls.length > 0) {
        for (let i = ls.length - 1; i >= 0; i--) {
          if (t >= ls[i].time) {
            idx = i;
            break;
          }
        }
        if (idx < 0) idx = 0;
      }

      if (idx !== lastIdxRef.current) {
        lastIdxRef.current = idx;
        setCurrentLineIndex(idx);
      }

      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  // 上报就绪，请求主窗口下发当前数据
  useEffect(() => {
    notifyLyricsReady().catch(() => {});
  }, []);

  const hasLyrics = track != null && lyrics.length > 0;
  const prevLine = currentLineIndex > 0 ? lyrics[currentLineIndex - 1] : null;
  const currentLine = currentLineIndex >= 0 ? lyrics[currentLineIndex] : null;
  const nextLine =
    currentLineIndex >= 0 && currentLineIndex + 1 < lyrics.length
      ? lyrics[currentLineIndex + 1]
      : null;

  return {
    track,
    hasLyrics,
    prevLine,
    currentLine,
    nextLine,
    isPlaying,
  };
}
