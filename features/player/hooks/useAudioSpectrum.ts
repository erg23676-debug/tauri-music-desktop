"use client";

import { useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";

/** 频谱数据接口 */
export interface AudioSpectrum {
  timestamp_ms: number;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
}

/** 判断是否在 Tauri 环境中 */
const isTauri = typeof window !== "undefined" && "__TAURI__" in window;

/**
 * 音频频谱分析 Hook
 *
 * 每帧从后端查询当前时间点的频谱数据，用于驱动 Three.js 粒子动画。
 *
 * @param audioRef - 音频元素引用
 * @param isPlaying - 是否正在播放
 * @param onSpectrum - 频谱数据回调
 */
export function useAudioSpectrum(
  audioRef: React.RefObject<HTMLAudioElement | null>,
  isPlaying: boolean,
  onSpectrum: (spectrum: AudioSpectrum) => void
) {
  const frameRef = useRef<number>(0);
  const callbackRef = useRef(onSpectrum);

  // 保持回调引用最新
  callbackRef.current = onSpectrum;

  const updateSpectrum = useCallback(async () => {
    if (!audioRef.current || !isTauri) return;

    // 时钟前瞻补偿（15ms 补偿 IPC 通信开销）
    const latencyCompensation = 15;
    const currentTimeMs =
      Math.floor(audioRef.current.currentTime * 1000) + latencyCompensation;

    try {
      const spectrum = await invoke<AudioSpectrum>("get_spectrum", {
        currentTimeMs,
      });
      if (spectrum) {
        callbackRef.current(spectrum);
        // 调试：每 60 帧输出一次
        if (Math.random() < 0.02) {
          console.log("[useAudioSpectrum] 收到频谱数据:", spectrum);
        }
      } else {
        // 调试：缓冲区为空
        if (Math.random() < 0.02) {
          console.log("[useAudioSpectrum] 缓冲区为空, currentTimeMs:", currentTimeMs);
        }
      }
    } catch (e) {
      // 调试：查询失败
      if (Math.random() < 0.02) {
        console.log("[useAudioSpectrum] 查询失败:", e);
      }
    }

    // 继续下一帧
    frameRef.current = requestAnimationFrame(updateSpectrum);
  }, [audioRef]);

  useEffect(() => {
    if (!isPlaying || !audioRef.current) return;

    // 开始查询频谱
    frameRef.current = requestAnimationFrame(updateSpectrum);

    return () => {
      // 停止查询
      cancelAnimationFrame(frameRef.current);
    };
  }, [isPlaying, audioRef, updateSpectrum]);
}

/**
 * 重置频谱缓冲区
 *
 * 切换歌曲时调用，清空旧的频谱数据。
 */
export async function resetSpectrum(): Promise<void> {
  if (!isTauri) return;
  try {
    await invoke("reset_spectrum");
  } catch {
    // 静默处理
  }
}

/**
 * 通知后端 Seek 操作
 *
 * 用户拖动进度条时调用，重置时间戳。
 */
export async function notifySeek(seekTimeMs: number): Promise<void> {
  if (!isTauri) return;
  try {
    await invoke("notify_seek", { seekTimeMs });
  } catch {
    // 静默处理
  }
}
