"use client";

import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/stores/player";
import { getSongUrl } from "@/lib/tauri/commands";
import { initSpectrumAnalyzer } from "./useAudioSpectrum";
import { notify } from "@/stores/notification";

/** 判断是否在 Tauri 环境中 */
const isTauri = typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);

/** 代理服务器端口（将在运行时检测） */
let proxyPort = 3030;

/**
 * 检测代理服务器端口
 * 尝试连接多个可能的端口，使用第一个成功的
 */
async function detectProxyPort(): Promise<number> {
  const ports = [3030, 3031, 3032, 3033, 3034];

  for (const port of ports) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/audio?url=test`, {
        method: 'HEAD',
        signal: AbortSignal.timeout(1000),
      });
      // 如果服务器响应（即使是 400 错误），说明端口可用
      console.log(`[useAudio] 代理服务器端口: ${port}`);
      return port;
    } catch {
      // 端口不可用，继续尝试下一个
    }
  }

  console.warn("[useAudio] 未找到代理服务器，使用默认端口 3030");
  return 3030;
}

// 在 Tauri 环境中检测代理端口
if (isTauri) {
  detectProxyPort().then(port => {
    proxyPort = port;
  });
}

/** 将原始 URL 转换为代理 URL（仅在 Tauri 环境中） */
function toProxyUrl(url: string): string {
  if (!isTauri) return url;
  // 已经是代理地址，直接返回
  if (url.includes(`127.0.0.1:${proxyPort}/api/audio`)) return url;
  return `http://127.0.0.1:${proxyPort}/api/audio?url=${encodeURIComponent(url)}`;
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

    // 显示 Toast 提示
    notify.error(`播放失败: ${reason}`);

    // 延迟状态更新，避免在 React 渲染周期内同步触发多次更新
    setTimeout(() => {
      if (failCountRef.current >= MAX_FAIL_COUNT) {
        // 连续失败达上限，停止播放
        console.error(
          `[play] 连续失败 ${MAX_FAIL_COUNT} 次，停止播放`
        );
        notify.error(`连续失败 ${MAX_FAIL_COUNT} 次，停止播放`);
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
    audioRef.current.crossOrigin = "anonymous"; // 允许跨域访问音频数据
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

      console.error("[useAudio] 音频错误详情:", {
        错误信息: errorMsg,
        音频源: target.src,
        网络状态: target.networkState,
        准备状态: target.readyState,
      });

      handlePlayFailure(errorMsg);
    };

    const handleProgress = () => {
      if (audio.buffered.length > 0 && audio.duration) {
        setBuffered((audio.buffered.end(0) / audio.duration) * 100);
      }
    };

    // 添加加载开始事件
    audio.addEventListener("loadstart", () => {
      console.log("[useAudio] 开始加载音频:", audio.src);
    });

    // 添加可以播放事件
    audio.addEventListener("canplay", () => {
      console.log("[useAudio] 音频可以播放:", {
        时长: audio.duration,
        音频源: audio.src,
      });
    });

    // 添加加载完成事件
    audio.addEventListener("loadeddata", () => {
      console.log("[useAudio] 音频数据已加载:", {
        时长: audio.duration,
        网络状态: audio.networkState,
        准备状态: audio.readyState,
      });
    });

    // 添加播放事件
    audio.addEventListener("play", () => {
      console.log("[useAudio] 音频开始播放");
    });

    // 添加暂停事件
    audio.addEventListener("pause", () => {
      console.log("[useAudio] 音频暂停");
    });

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
    audio.removeAttribute("src"); // 移除 src 属性，而不是设置为空字符串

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

      console.log("[useAudio] 音频源信息:", {
        原始URL: audioUrl.substring(0, 80) + "...",
        代理URL: audioSrc.substring(0, 80) + "...",
        是否通过代理: audioSrc.includes("127.0.0.1:3030"),
        isTauri,
      });

      // 注意：不要在这里更新 store 中的 current，会导致无限循环
      // current 变化会触发 useEffect 重新执行

      audio.src = audioSrc;
      audio.load();

      if (isPlaying) {
        console.log("[useAudio] 尝试播放音频...");
        try {
          await audio.play();
          console.log("[useAudio] ✓ audio.play() 成功");
        } catch (e: any) {
          // 会话熔断
          if (playSessionRef.current !== sessionId) return;
          // AbortError 是正常的（快速切歌导致），不算失败
          if (e.name !== "AbortError") {
            console.error("[useAudio] ✗ audio.play() 失败:", e.message);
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
      // 初始化频谱分析器（用户交互后）
      initSpectrumAnalyzer();

      audio.play().then(() => {
        console.log("[useAudio] ✓ 播放成功");
      }).catch((e) => {
        if (e.name !== "AbortError") {
          console.error("[useAudio] ✗ 播放失败:", e.message);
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

  // 暴露 audioRef 供其他 hook 使用
  return { audioRef };
}
