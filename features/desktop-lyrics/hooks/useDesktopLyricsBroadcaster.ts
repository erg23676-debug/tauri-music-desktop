"use client";

import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/stores/player";
import { useDesktopLyricsStore } from "@/stores/desktop-lyrics";
import {
  pushLyricsData,
  pushLyricsTick,
  onLyricsWindowReady,
  onLyricsWindowClosed,
  type DesktopLyricsTrackPayload,
} from "@/lib/tauri/desktop-lyrics";

/**
 * 主窗口侧的桌面歌词广播器。
 *
 * 主窗口与桌面歌词窗口是两个独立 webview，Zustand store 不跨窗口共享，因此用
 * Tauri 事件传递状态。为降低跨窗口通信开销，采用「时间基准」而非逐帧推送：
 * - 切歌 / 播放暂停 / 拖动进度 / 每 2 秒漂移校正时下发一次 tick
 * - 歌词窗口据此本地推进时钟，逐行高亮
 */
export function useDesktopLyricsBroadcaster() {
  const enabled = useDesktopLyricsStore((s) => s.enabled);
  const syncClosed = useDesktopLyricsStore((s) => s.syncClosed);

  const current = usePlayerStore((s) => s.current);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isSeeking = usePlayerStore((s) => s.isSeeking);

  // 持有最新 enabled，供仅依赖 [] 的监听器内部读取
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  // 推送时间基准（次秒级开销，状态变化时调用）
  const pushTick = () => {
    const { currentTime, isPlaying: playing } = usePlayerStore.getState();
    pushLyricsTick({
      baseTime: currentTime,
      at: Date.now(),
      playing,
    });
  };

  const pushData = () => {
    const { current: c } = usePlayerStore.getState();
    if (!c) return;
    const payload: DesktopLyricsTrackPayload = {
      title: c.title,
      artist: c.artist,
      provider: c.provider,
      platformId: c.platformId,
      cover: c.cover,
    };
    pushLyricsData(payload);
  };

  // 切歌：下发元数据 + 时间基准（新歌 currentTime 通常为 0）
  useEffect(() => {
    if (!enabled || !current) return;
    pushData();
    pushTick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, current]);

  // 播放 / 暂停：下发时间基准
  useEffect(() => {
    if (!enabled) return;
    pushTick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, isPlaying]);

  // 拖动进度：isSeeking 抬起瞬间下发目标时间
  useEffect(() => {
    if (!enabled || !isSeeking) return;
    pushTick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, isSeeking]);

  // 漂移校正：播放中每 2 秒同步一次时间基准
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      const { isPlaying: playing, current: c } = usePlayerStore.getState();
      if (!playing || !c) return;
      pushTick();
    }, 2000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // 监听歌词窗口就绪：补发当前数据
  useEffect(() => {
    const un = onLyricsWindowReady(() => {
      if (enabledRef.current) {
        pushData();
        pushTick();
      }
    });
    return () => {
      un.then((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 监听歌词窗口被关闭：同步开关状态
  useEffect(() => {
    const un = onLyricsWindowClosed(() => {
      syncClosed();
    });
    return () => {
      un.then((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
