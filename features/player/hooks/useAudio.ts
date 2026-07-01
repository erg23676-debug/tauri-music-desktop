"use client";

import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/stores/player";
import { getSongUrl } from "@/lib/tauri/commands";
import { notifySeek, resetSpectrum } from "./useAudioSpectrum";

/** 判断是否在 Tauri 环境中 */
const isTauri = typeof window !== "undefined" && "__TAURI__" in window;

/** 将原始 URL 转换为代理 URL（仅在 Tauri 环境中） */
function toProxyUrl(url: string): string {
  if (!isTauri) return url;
  // 已经是代理地址，直接返回
  if (url.includes("127.0.0.1:3030/api/audio")) return url;
  return `http://127.0.0.1:3030/api/audio?url=${encodeURIComponent(url)}`;
}

/** 最大连续失败次数，超过后停止播放 */
const MAX_FAIL_COUNT = 3;

/**
 * 音频控制 hook
 * 管理音频播放、暂停、进度、音量等
 * 将音频状态同步到 player store
 */
export function useAudio() {
  const {
    current,
    isPlaying,
    volume,
    isMuted,
    isSeeking,
    progress,
    needReplay,
    setProgress,
    setBuffered,
    setCurrentTime,
    setDuration,
    setNeedReplay,
    playNext,
    pause,
  } = usePlayerStore();

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // 并发播放修复：会话 ID 机制
  const playSessionRef = useRef(0);

  // 播放失败处理相关 refs
  const attemptFailedRef = useRef(false); // 当前尝试是否已标记失败（去重用）
  const failCountRef = useRef(0); // 连续失败计数
  const hasPlayedSuccessfullyRef = useRef(false); // 是否曾经成功播放过

  /**
   * 统一的播放失败处理入口
   * - 对同一次尝试的多次触发去重（Err + 事件只算一次）
   * - 连续失败达上限则停止播放
   *
   * 使用 setTimeout 延迟状态更新，避免 React "Maximum update depth exceeded" 错误
   */
  const handlePlayFailure = (reason: string) => {
    // 去重：同一次尝试只处理一次
    if (attemptFailedRef.current) return;
    attemptFailedRef.current = true;

    failCountRef.current += 1;
    console.error(
      `[play] ${reason} (${failCountRef.current}/${MAX_FAIL_COUNT})`
    );

    // 延迟状态更新，避免在 React 渲染周期内同步触发多次更新
    setTimeout(() => {
      if (failCountRef.current >= MAX_FAIL_COUNT) {
        // 连续失败达上限，停止播放
        console.error(
          `[play] 连续失败 ${MAX_FAIL_COUNT} 次，停止播放`
        );
        pause();
        failCountRef.current = 0; // 重置，下次可以重试
      } else {
        // 还有重试机会，跳到下一首
        playNext();
      }
    }, 0);
  };

  /**
   * 重置失败计数（成功播放时调用）
   */
  const resetFailCount = () => {
    if (failCountRef.current > 0) {
      console.log(`[play] 播放成功，重置失败计数`);
    }
    failCountRef.current = 0;
    hasPlayedSuccessfullyRef.current = true;
  };

  // 初始化音频元素
  useEffect(() => {
    if (typeof window === "undefined") return;

    audioRef.current = new Audio();
    audioRef.current.preload = "auto";

    const audio = audioRef.current;

    // 音频事件监听 - 同步到 store
    const handleTimeUpdate = () => {
      if (audio.duration) {
        setProgress((audio.currentTime / audio.duration) * 100);
        setCurrentTime(audio.currentTime);

        // 真正播放出声（currentTime > 0）时重置失败计数
        if (audio.currentTime > 0) {
          resetFailCount();
        }
      }
    };

    const handleLoadedMetadata = () => {
      setDuration(audio.duration);
    };

    const handleEnded = () => {
      // 正常播放结束，重置失败计数
      resetFailCount();
      playNext();
    };

    const handleError = (e: Event) => {
      // 播放错误，使用统一入口处理
      const target = e.target as HTMLAudioElement;
      const error = target.error;
      const errorMsg = error
        ? `MediaError code=${error.code}: ${error.message}`
        : "未知播放错误";
      handlePlayFailure(errorMsg);
    };

    const handleProgress = () => {
      if (audio.buffered.length > 0 && audio.duration) {
        setBuffered((audio.buffered.end(0) / audio.duration) * 100);
      }
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);
    audio.addEventListener("progress", handleProgress);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      audio.removeEventListener("progress", handleProgress);
      audio.pause();
      audio.src = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 当歌曲变化时，加载新的音频
  useEffect(() => {
    if (!audioRef.current || !current) return;

    const audio = audioRef.current;

    // 递增会话 ID
    const sessionId = ++playSessionRef.current;

    // 每次新尝试开头重置去重标记
    attemptFailedRef.current = false;

    // 先暂停当前播放
    audio.pause();
    audio.src = "";

    // 重置频谱缓冲区
    resetSpectrum();

    // 加载并播放音频的异步函数
    const loadAndPlay = async () => {
      let audioUrl = current.url;

      // 如果 URL 为空但有平台信息，先获取 URL
      if (!audioUrl && current.provider && current.platformId) {
        try {
          audioUrl = await getSongUrl(current.provider, current.platformId);
        } catch (error) {
          // 会话熔断：检查是否是最新请求
          if (playSessionRef.current !== sessionId) return;
          handlePlayFailure(`获取播放链接失败: ${error}`);
          return;
        }
      }

      // 会话熔断：检查是否是最新请求
      if (playSessionRef.current !== sessionId) return;

      // 检查 URL 是否有效
      if (!audioUrl) {
        handlePlayFailure("播放链接为空");
        return;
      }

      // Tauri 环境下通过代理服务器播放，避免跨域问题
      const audioSrc = toProxyUrl(audioUrl);

      // 注意：不要在这里更新 store 中的 current，会导致无限循环
      // current 变化会触发 useEffect 重新执行

      audio.src = audioSrc;
      audio.load();

      if (isPlaying) {
        try {
          await audio.play();
        } catch (e: any) {
          // 会话熔断
          if (playSessionRef.current !== sessionId) return;
          // AbortError 是正常的（快速切歌导致），不算失败
          if (e.name !== "AbortError") {
            handlePlayFailure(`播放失败: ${e.message}`);
          }
        }
      }
    };

    loadAndPlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // 播放/暂停控制
  useEffect(() => {
    if (!audioRef.current) return;

    const audio = audioRef.current;

    if (isPlaying) {
      audio.play().catch((e) => {
        if (e.name !== "AbortError") {
          handlePlayFailure(`播放失败: ${e.message}`);
        }
      });
    } else {
      audio.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  // 音量控制
  useEffect(() => {
    if (!audioRef.current) return;

    audioRef.current.volume = isMuted ? 0 : volume / 100;
  }, [volume, isMuted]);

  // 当用户 seek 时，同步到音频并通知后端重置时间戳
  useEffect(() => {
    if (!audioRef.current || !audioRef.current.duration || !isSeeking) return;

    const seekTime = (progress / 100) * audioRef.current.duration;
    audioRef.current.currentTime = seekTime;

    // 通知后端重置频谱分析器的时间戳
    const seekTimeMs = Math.floor(seekTime * 1000);
    notifySeek(seekTimeMs);
  }, [isSeeking, progress]);

  // 单曲循环：重新播放
  useEffect(() => {
    if (!audioRef.current || !needReplay) return;

    const audio = audioRef.current;
    audio.currentTime = 0;
    audio.play().catch(console.error);
    setNeedReplay(false);
  }, [needReplay, setNeedReplay]);

  // 暴露 audioRef 供其他 hook 使用
  return { audioRef };
}
