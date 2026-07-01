"use client";

import { useEffect, useRef, useCallback } from "react";

/** 频谱数据接口 */
export interface AudioSpectrum {
  timestamp_ms: number;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
}

/**
 * 音频频谱分析器（Web Audio API）
 *
 * 在用户交互时创建 AudioContext，避免自动播放限制
 */
class SpectrumAnalyzer {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private connectedAudio: HTMLAudioElement | null = null;
  private isInitialized: boolean = false;

  /**
   * 初始化分析器（必须在用户交互后调用）
   */
  async init(): Promise<boolean> {
    if (this.isInitialized && this.audioContext?.state === 'running') {
      return true;
    }

    try {
      console.log("[SpectrumAnalyzer] 初始化 AudioContext...");
      this.audioContext = new AudioContext();

      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;

      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
      this.isInitialized = true;

      console.log("[SpectrumAnalyzer] ✓ AudioContext 初始化成功:", this.audioContext.state);
      return true;
    } catch (e) {
      console.error("[SpectrumAnalyzer] ✗ 初始化失败:", e);
      return false;
    }
  }

  /**
   * 连接到音频元素
   */
  async connect(audio: HTMLAudioElement): Promise<boolean> {
    if (!this.isInitialized) {
      const initialized = await this.init();
      if (!initialized) return false;
    }

    // 如果已经连接到同一个音频元素，跳过
    if (this.connectedAudio === audio && this.audioContext?.state === 'running') {
      return true;
    }

    // 检查音频状态
    console.log("[SpectrumAnalyzer] 音频状态:", {
      src: audio.src ? "有" : "无",
      paused: audio.paused,
      readyState: audio.readyState,
      networkState: audio.networkState,
      currentTime: audio.currentTime,
    });

    // 检查音频是否加载完成
    if (!audio.src) {
      console.log("[SpectrumAnalyzer] 音频源为空");
      return false;
    }

    if (audio.readyState < 2) {
      console.log("[SpectrumAnalyzer] 音频未加载完成，readyState:", audio.readyState);
      return false;
    }

    // 断开旧连接
    this.disconnectSource();

    try {
      // 确保 AudioContext 处于运行状态
      if (this.audioContext!.state === 'suspended') {
        console.log("[SpectrumAnalyzer] 恢复 AudioContext...");
        await this.audioContext!.resume();
      }

      console.log("[SpectrumAnalyzer] 创建 MediaElementAudioSource...");
      this.source = this.audioContext!.createMediaElementSource(audio);
      console.log("[SpectrumAnalyzer] ✓ MediaElementAudioSource 创建成功");

      console.log("[SpectrumAnalyzer] 连接 source -> analyser...");
      this.source.connect(this.analyser!);
      console.log("[SpectrumAnalyzer] ✓ source -> analyser 连接成功");

      console.log("[SpectrumAnalyzer] 连接 analyser -> destination...");
      this.analyser!.connect(this.audioContext!.destination);
      console.log("[SpectrumAnalyzer] ✓ analyser -> destination 连接成功");

      this.connectedAudio = audio;
      console.log("[SpectrumAnalyzer] ✓ 已连接到音频元素, AudioContext 状态:", this.audioContext!.state);

      return true;
    } catch (e: any) {
      console.error("[SpectrumAnalyzer] ✗ 连接失败:", e.message);
      return false;
    }
  }

  /**
   * 断开源连接（不断开 AudioContext）
   */
  private disconnectSource(): void {
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    this.connectedAudio = null;
  }

  /**
   * 完全断开连接
   */
  disconnect(): void {
    this.disconnectSource();
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    this.analyser = null;
    this.dataArray = null;
    this.isInitialized = false;
  }

  /**
   * 获取频谱数据
   */
  getSpectrum(): AudioSpectrum | null {
    if (!this.analyser || !this.dataArray) return null;

    this.analyser.getByteFrequencyData(this.dataArray);

    const bufferLength = this.dataArray.length;
    const bassEnd = Math.floor(bufferLength * 0.15);
    const midEnd = Math.floor(bufferLength * 0.5);

    let bassSum = 0;
    let midSum = 0;
    let trebleSum = 0;
    let totalSum = 0;

    for (let i = 0; i < bufferLength; i++) {
      const value = this.dataArray[i] / 255;
      totalSum += value;

      if (i < bassEnd) {
        bassSum += value;
      } else if (i < midEnd) {
        midSum += value;
      } else {
        trebleSum += value;
      }
    }

    const bass = bassEnd > 0 ? bassSum / bassEnd : 0;
    const mid = midEnd > bassEnd ? midSum / (midEnd - bassEnd) : 0;
    const treble = bufferLength > midEnd ? trebleSum / (bufferLength - midEnd) : 0;
    const energy = totalSum / bufferLength;

    return { timestamp_ms: Date.now(), bass, mid, treble, energy };
  }
}

// 全局分析器实例
let analyzer: SpectrumAnalyzer | null = null;
let initPromise: Promise<boolean> | null = null;

/**
 * 初始化频谱分析器（必须在用户交互后调用）
 */
export async function initSpectrumAnalyzer(): Promise<boolean> {
  if (analyzer?.isInitialized) return true;
  if (initPromise) return initPromise;

  analyzer = new SpectrumAnalyzer();
  initPromise = analyzer.init();
  return initPromise;
}

/**
 * 音频频谱分析 Hook
 */
export function useAudioSpectrum(
  audioRef: React.RefObject<HTMLAudioElement | null>,
  isPlaying: boolean,
  onSpectrum: (spectrum: AudioSpectrum) => void
) {
  const frameRef = useRef<number>(0);
  const callbackRef = useRef(onSpectrum);
  const connectedRef = useRef(false);

  callbackRef.current = onSpectrum;

  const updateSpectrum = useCallback(async () => {
    if (!audioRef.current) {
      frameRef.current = requestAnimationFrame(updateSpectrum);
      return;
    }

    // 如果还没有初始化，等待初始化
    if (!analyzer?.isInitialized) {
      frameRef.current = requestAnimationFrame(updateSpectrum);
      return;
    }

    // 如果还没有连接，尝试连接
    if (!connectedRef.current || analyzer.connectedAudio !== audioRef.current) {
      console.log("[useAudioSpectrum] 尝试连接音频元素...");
      const connected = await analyzer.connect(audioRef.current);
      if (connected) {
        connectedRef.current = true;
        console.log("[useAudioSpectrum] ✓ 连接成功");
      } else {
        console.log("[useAudioSpectrum] ✗ 连接失败");
      }
    }

    // 获取频谱数据
    const spectrum = analyzer.getSpectrum();
    if (spectrum) {
      callbackRef.current(spectrum);
    }

    frameRef.current = requestAnimationFrame(updateSpectrum);
  }, [audioRef]);

  useEffect(() => {
    if (!isPlaying || !audioRef.current) return;

    frameRef.current = requestAnimationFrame(updateSpectrum);

    return () => {
      cancelAnimationFrame(frameRef.current);
    };
  }, [isPlaying, audioRef, updateSpectrum]);

  useEffect(() => {
    return () => {
      if (analyzer) {
        analyzer.disconnect();
        analyzer = null;
        initPromise = null;
      }
    };
  }, []);
}

/**
 * 重置频谱缓冲区（保留接口兼容）
 */
export async function resetSpectrum(): Promise<void> {}

/**
 * 通知后端 Seek 操作（保留接口兼容）
 */
export async function notifySeek(seekTimeMs: number): Promise<void> {}
