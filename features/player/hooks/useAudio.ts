"use client";

import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/stores/player";
import { getSongUrl } from "@/lib/tauri/commands";

/** 判断是否在 Tauri 环境中 */
const isTauri = typeof window !== "undefined" && "__TAURI__" in window;

/** 将原始 URL 转换为代理 URL（仅在 Tauri 环境中） */
function toProxyUrl(url: string): string {
  if (!isTauri) return url;
  // 已经是代理地址，直接返回
  if (url.includes("127.0.0.1:3030/api/audio")) return url;
  return `http://127.0.0.1:3030/api/audio?url=${encodeURIComponent(url)}`;
}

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
  } = usePlayerStore();

  const audioRef = useRef<HTMLAudioElement | null>(null);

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
      }
    };

    const handleLoadedMetadata = () => {
      setDuration(audio.duration);
    };

    const handleEnded = () => {
      playNext();
    };

    const handleError = () => {
      console.error("音频播放失败，自动切换下一首");
      playNext();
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
  }, [setProgress, setCurrentTime, setDuration, setBuffered, playNext]);

  // 当歌曲变化时，加载新的音频
  useEffect(() => {
    if (!audioRef.current || !current) return;

    const audio = audioRef.current;

    // 先暂停当前播放
    audio.pause();

    // 如果 URL 为空但有平台信息，先获取 URL
    if (!current.url && current.provider && current.platformId) {
      getSongUrl(current.provider, current.platformId)
        .then((url) => {
          // Tauri 环境下通过代理服务器播放，避免跨域问题
          const audioSrc = toProxyUrl(url);
          // 更新当前歌曲的 URL
          usePlayerStore.setState((state) => ({
            current: state.current ? { ...state.current, url: audioSrc } : null,
          }));
          audio.src = audioSrc;
          audio.load();
          if (isPlaying) {
            audio.play().catch((e) => {
              if (e.name !== 'AbortError') console.error(e);
            });
          }
        })
        .catch((error) => {
          console.error("获取播放链接失败:", error);
          playNext();
        });
      return;
    }

    // Tauri 环境下通过代理，开发环境直接使用
    audio.src = toProxyUrl(current.url);
    audio.load();

    if (isPlaying) {
      audio.play().catch((e) => {
        if (e.name !== 'AbortError') console.error(e);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // 播放/暂停控制
  useEffect(() => {
    if (!audioRef.current) return;

    const audio = audioRef.current;

    if (isPlaying) {
      audio.play().catch((e) => {
        if (e.name !== 'AbortError') console.error(e);
      });
    } else {
      audio.pause();
    }
  }, [isPlaying]);

  // 音量控制
  useEffect(() => {
    if (!audioRef.current) return;

    audioRef.current.volume = isMuted ? 0 : volume / 100;
  }, [volume, isMuted]);

  // 当用户 seek 时，同步到音频
  useEffect(() => {
    if (!audioRef.current || !audioRef.current.duration || !isSeeking) return;

    const seekTime = (progress / 100) * audioRef.current.duration;
    audioRef.current.currentTime = seekTime;
  }, [isSeeking, progress]);

  // 单曲循环：重新播放
  useEffect(() => {
    if (!audioRef.current || !needReplay) return;

    const audio = audioRef.current;
    audio.currentTime = 0;
    audio.play().catch(console.error);
    setNeedReplay(false);
  }, [needReplay, setNeedReplay]);
}