"use client";

import { useCallback, useEffect } from "react";
import { usePlayerStore } from "@/stores/player";
import type { Track } from "../types";

/**
 * 播放器逻辑 hook
 * 封装播放器的常用操作和状态管理
 */
export function usePlayer() {
  const {
    current,
    queue,
    isPlaying,
    play,
    pause,
    toggle,
    setQueue,
  } = usePlayerStore();

  // 播放指定歌曲
  const playTrack = useCallback(
    (track: Track) => {
      play(track);
    },
    [play]
  );

  // 播放歌曲列表
  const playTracks = useCallback(
    (tracks: Track[], startIndex = 0) => {
      setQueue(tracks);
      if (tracks.length > 0) {
        const trackToPlay = tracks[startIndex] || tracks[0];
        play(trackToPlay);
      }
    },
    [setQueue, play]
  );

  // 添加到播放队列
  const addToQueue = useCallback(
    (track: Track) => {
      const newQueue = [...queue, track];
      setQueue(newQueue);
    },
    [queue, setQueue]
  );

  // 添加多首歌曲到队列
  const addTracksToQueue = useCallback(
    (tracks: Track[]) => {
      const newQueue = [...queue, ...tracks];
      setQueue(newQueue);
    },
    [queue, setQueue]
  );

  // 从队列中移除歌曲
  const removeFromQueue = useCallback(
    (trackId: string) => {
      const newQueue = queue.filter((track) => track.id !== trackId);
      setQueue(newQueue);
    },
    [queue, setQueue]
  );

  // 清空播放队列
  const clearQueue = useCallback(() => {
    setQueue([]);
  }, [setQueue]);

  // 播放上一首
  const playPrevious = useCallback(() => {
    if (!current || queue.length === 0) return;

    const currentIndex = queue.findIndex((track) => track.id === current.id);
    if (currentIndex > 0) {
      const previousTrack = queue[currentIndex - 1];
      play(previousTrack);
    } else {
      // 如果已经是第一首，跳到最后一首
      const lastTrack = queue[queue.length - 1];
      play(lastTrack);
    }
  }, [current, queue, play]);

  // 播放下一首
  const playNext = useCallback(() => {
    if (!current || queue.length === 0) return;

    const currentIndex = queue.findIndex((track) => track.id === current.id);
    if (currentIndex < queue.length - 1) {
      const nextTrack = queue[currentIndex + 1];
      play(nextTrack);
    } else {
      // 如果已经是最后一首，跳到第一首
      const firstTrack = queue[0];
      play(firstTrack);
    }
  }, [current, queue, play]);

  // 获取当前歌曲在队列中的索引
  const currentIndex = current
    ? queue.findIndex((track) => track.id === current.id)
    : -1;

  // 是否有上一首
  const hasPrevious = queue.length > 1;

  // 是否有下一首
  const hasNext = queue.length > 1;

  return {
    // 状态
    current,
    queue,
    isPlaying,
    currentIndex,
    hasPrevious,
    hasNext,

    // 操作
    playTrack,
    playTracks,
    addToQueue,
    addTracksToQueue,
    removeFromQueue,
    clearQueue,
    playPrevious,
    playNext,
    pause,
    toggle,
  };
}