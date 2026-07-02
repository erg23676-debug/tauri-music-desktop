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
  private gainNode: GainNode | null = null;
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
      this.audioContext = new AudioContext();

      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;

      this.gainNode = this.audioContext.createGain();
      this.gainNode.gain.value = 1.0;

      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
      this.isInitialized = true;

      return true;
    } catch (e) {
      console.error("[SpectrumAnalyzer] 初始化失败:", e);
      return false;
    }
  }

  /**
   * 设置音量（通过 GainNode）
   */
  setVolume(volume: number): void {
    if (this.gainNode) {
      this.gainNode.gain.value = volume;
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

    // 如果已经连接到同一个音频元素，直接返回
    if (this.connectedAudio === audio && this.source) {
      return true;
    }

    // 检查音频是否加载完成
    if (!audio.src || audio.readyState < 2) {
      return false;
    }

    // 检查音频元素是否已经有 source node
    // 如果是，我们无法重新创建，只能重用
    if (this.connectedAudio === audio && !this.source) {
      // 这种情况不应该发生，但如果发生了，我们需要重新创建
      // 但由于 Web Audio API 的限制，我们无法重新创建
      return false;
    }

    try {
      // 确保 AudioContext 处于运行状态
      if (this.audioContext!.state === 'suspended') {
        await this.audioContext!.resume();
      }

      // 创建新的 source node
      this.source = this.audioContext!.createMediaElementSource(audio);
      // source -> gainNode -> analyser -> destination
      this.source.connect(this.gainNode!);
      this.gainNode!.connect(this.analyser!);
      this.analyser!.connect(this.audioContext!.destination);

      // 音频元素音量设为1，通过 GainNode 控制音量
      audio.volume = 1.0;

      this.connectedAudio = audio;
      return true;
    } catch (e: any) {
      // 如果错误是因为已经关联了 source node，尝试重用
      if (e.message.includes("already associated")) {
        // 音频元素已经关联了 source node，我们无法重新创建
        // 这种情况下，我们需要等待音频元素重新创建
        return false;
      }
      console.error("[SpectrumAnalyzer] 连接失败:", e.message);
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
let globalConnectedAudio: HTMLAudioElement | null = null;

/**
 * 初始化频谱分析器（必须在用户交互后调用）
 */
export async function initSpectrumAnalyzer(): Promise<boolean> {
  if (analyzer) return true;
  if (initPromise) return initPromise;

  analyzer = new SpectrumAnalyzer();
  initPromise = analyzer.init();
  return initPromise;
}

/**
 * 设置频谱分析器音量（通过 GainNode）
 */
export function setSpectrumVolume(volume: number): void {
  if (analyzer) {
    analyzer.setVolume(volume);
  }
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

  callbackRef.current = onSpectrum;

  const updateSpectrum = useCallback(async () => {
    if (!audioRef.current) {
      frameRef.current = requestAnimationFrame(updateSpectrum);
      return;
    }

    // 如果还没有初始化，等待初始化
    if (!analyzer) {
      frameRef.current = requestAnimationFrame(updateSpectrum);
      return;
    }

    // 如果还没有连接或音频元素变化，尝试连接
    if (globalConnectedAudio !== audioRef.current) {
      const connected = await analyzer.connect(audioRef.current);
      if (connected) {
        globalConnectedAudio = audioRef.current;
      }
    }

    // 获取频谱数据
    if (globalConnectedAudio === audioRef.current) {
      const spectrum = analyzer.getSpectrum();
      if (spectrum) {
        callbackRef.current(spectrum);
      }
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
        globalConnectedAudio = null;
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
