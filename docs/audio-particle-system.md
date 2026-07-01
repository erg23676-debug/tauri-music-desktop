# Three.js 音频粒子律动系统 - 开发文档

## 目录

1. [项目概述](#1-项目概述)
2. [架构设计](#2-架构设计)
3. [技术方案详细说明](#3-技术方案详细说明)
4. [实施步骤](#4-实施步骤)
5. [核心代码实现](#5-核心代码实现)
6. [测试方案](#6-测试方案)
7. [注意事项与风险](#7-注意事项与风险)

---

## 1. 项目概述

### 1.1 背景

当前项目的 `ImmersiveView` 组件使用 Three.js 实现粒子动画效果，但粒子运动使用的是**模拟数据**（正弦波），无法与音乐实时同步。

### 1.2 目标

实现**背景图粒子跟随音乐实时律动**，让粒子动画能够：

- 精确响应低音（bass）、中音（mid）、高音（treble）
- 实时踩点，音画同步
- 支持网易云/QQ音乐等线上音频源

### 1.3 核心挑战

| 挑战 | 说明 |
|------|------|
| **跨域安全沙箱** | 浏览器 CORS 限制导致 `createMediaElementSource` 静音 |
| **流式阻塞** | 线上直链不支持 Seek，导致下载阻塞 |
| **预加载抢跑** | 浏览器预加载导致动画比音乐超前 |
| **JS 线程性能** | 前端 FFT 计算阻塞渲染线程 |
| **并发播放** | 快速切歌导致多首歌曲同时播放 |

---

## 2. 架构设计

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Rust 后端 (Tauri)                            │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│   音频 URL (网易云/QQ音乐)                                          │
│         │                                                           │
│         ▼                                                           │
│   ┌─────────────────────────────────────────────────────────────┐   │
│   │                    Proxy (127.0.0.1:3030)                   │   │
│   │                                                             │   │
│   │   reqwest::get(url) → response.bytes_stream()               │   │
│   │         │                                                   │   │
│   │         ├──→ Chunk 转发给前端 ──→ <audio> 播放              │   │
│   │         │                                                   │   │
│   │         └──→ 送入分析缓冲区                                 │   │
│   │                │                                            │   │
│   │                ▼                                            │   │
│   │   ┌─────────────────────────────────────────────────────┐   │   │
│   │   │              分析模块 (tokio::spawn)                │   │   │
│   │   │                                                     │   │   │
│   │   │   symphonia 流式解码 → rustfft FFT 计算              │   │   │
│   │   │         │                                           │   │   │
│   │   │         ▼                                           │   │   │
│   │   │   SpectrumBuffer { timestamp_ms, bass, mid, treble } │   │   │
│   │   └─────────────────────────────────────────────────────┘   │   │
│   └─────────────────────────────────────────────────────────────┘   │
│                              │                                      │
│                              ▼                                      │
│                    Tauri Command: get_spectrum(current_time_ms)      │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        前端 (Next.js)                               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│   ┌─────────────────────────────────────────────────────────────┐   │
│   │  <audio> 标签播放音频（使用代理 URL）                        │   │
│   └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│   ┌─────────────────────────────────────────────────────────────┐   │
│   │  每帧渲染循环：                                              │   │
│   │    1. 获取 audio.currentTime                                 │   │
│   │    2. invoke('get_spectrum', { currentTimeMs })              │   │
│   │    3. Lerp 平滑处理                                          │   │
│   │    4. 更新 Three.js uniforms                                 │   │
│   └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│   ┌─────────────────────────────────────────────────────────────┐   │
│   │  并发播放修复：playSessionRef 会话 ID 机制                   │   │
│   └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 数据流

```
音频数据流：
  网易云 URL → Rust Proxy → 前端 <audio> → 声卡播放

频谱数据流：
  Rust Proxy → FFT 分析 → SpectrumBuffer → 前端查询 → Three.js 渲染

同步机制：
  前端每帧发送 currentTimeMs → 后端返回对应频谱 → 音画同步
```

### 2.3 关键设计决策

| 决策 | 选择 | 原因 |
|------|------|------|
| 分析位置 | Rust 后端 | 避免跨域、避免阻塞 JS 线程 |
| 通信方式 | 前端查询（Pull） | 解决预加载抢跑问题 |
| 播放方式 | 保留 `<audio>` 标签 | 降低实现复杂度，保证播放稳定性 |
| 并发控制 | 会话 ID 熔断 | 防止快速切歌导致多轨冲突 |

---

## 3. 技术方案详细说明

### 3.1 解决的问题

#### 3.1.1 跨域安全沙箱问题

**问题**：浏览器的 `createMediaElementSource()` 在处理跨域音频时会强制静音。

**解决**：Rust 后端直接用 `reqwest` 下载音频，完全绕过浏览器 CORS 限制。

```
浏览器 <audio> 标签 → CORS 限制 → 静音
Rust reqwest → 无 CORS 限制 → 正常下载
```

#### 3.1.2 预加载抢跑问题

**问题**：浏览器会疯狂预加载音频数据，导致后端分析到"未来"的数据。

**解决**：改为前端查询模式，后端只返回当前时间点的频谱数据。

```
传统模式（Push）：
  后端分析 → 立即发送 → 前端接收 → 动画抢跑 ❌

新模式（Pull）：
  前端每帧查询 currentTimeMs → 后端返回对应频谱 → 音画同步 ✅
```

#### 3.1.3 JS 线程性能问题

**问题**：前端 FFT 计算会阻塞 Three.js 渲染。

**解决**：FFT 计算在 Rust 后端完成，通过 Tauri IPC 异步通信。

#### 3.1.4 并发播放问题

**问题**：快速切歌导致多个 `getSongUrl()` Promise 并行，旧的 Promise 无法被 `.pause()` 阻断。

**解决**：使用 `playSessionRef` 会话 ID 机制，确保只有最新一次播放生效。

### 3.2 时间戳换算原理

```rust
// 时间戳 = (累计采样数 / 声道数) / 采样率 * 1000
//
// 示例：
//   采样率 = 44100 Hz
//   声道数 = 2 (立体声)
//   累计采样数 = 88200 (已处理 1 秒的音频)
//
//   timestamp_ms = (88200 / 2) / 44100 * 1000 = 1000 ms
```

### 3.3 前端平滑处理

#### 3.3.1 时钟前瞻补偿

```typescript
// 补偿 IPC 通信延迟（约 15ms）
const latencyCompensation = 15;
const currentTimeMs = Math.floor(audio.currentTime * 1000) + latencyCompensation;
```

#### 3.3.2 线性插值（Lerp）

```typescript
// 快攻慢回，消除微小跳跃
const lerpFactor = 0.15;
bass += (target.bass - current.bass) * lerpFactor;
```

### 3.4 Seek 操作处理

#### 3.4.1 问题分析

当用户拖动进度条时：

```
用户拖动进度条到 60s 位置
         │
         ▼
浏览器 <audio> 发起新的 HTTP Range 请求
         │
         ▼
Rust Proxy 收到新的连接请求（从某个字节偏移开始）
         │
         ▼
如果不重置 total_samples_processed：
  - 新的 chunk 从 60s 开始
  - 但 total_samples_processed 仍从 0 累计
  - 计算出的时间戳 = 0ms，而不是 60000ms
  - 前端查询 60000ms → 找不到数据 → 动画错位 ❌
```

#### 3.4.2 解决方案

**后端检测 Seek 并重置时间戳**：

```rust
impl SpectrumBuffer {
    /// Seek 操作时重置时间戳
    pub fn seek_to(&mut self, seek_time_ms: u64, sample_rate: u32, channels: u32) {
        // 清空旧的频谱数据
        self.frames.clear();

        // 重置累计采样数，使其与 seek 时间对齐
        // total_samples = (seek_time_ms / 1000) * sample_rate * channels
        self.total_samples_processed =
            (seek_time_ms as f64 / 1000.0 * sample_rate as f64 * channels as f64) as u64;

        println!("[analyzer] Seek to {}ms, reset total_samples to {}",
            seek_time_ms, self.total_samples_processed);
    }
}
```

**前端 Seek 时通知后端**：

```typescript
// 在 seek 时通知后端重置时间戳
useEffect(() => {
    if (!audioRef.current || !isSeeking) return;

    const seekTimeMs = Math.floor(audioRef.current.currentTime * 1000);

    // 通知后端重置分析器
    invoke('notify_seek', { seekTimeMs }).catch(console.error);

}, [isSeeking]);
```

#### 3.4.3 完整的 Seek 处理流程

```
用户拖动进度条到 60s
         │
         ▼
前端: isSeeking = true
         │
         ▼
前端: invoke('notify_seek', { seekTimeMs: 60000 })
         │
         ▼
后端: SpectrumBuffer.seek_to(60000, 44100, 2)
      - 清空旧频谱数据
      - total_samples_processed = 60000 / 1000 * 44100 * 2 = 5292000
         │
         ▼
浏览器: <audio> 发起 Range 请求（从某个字节偏移开始）
         │
         ▼
后端: Proxy 检测到新的 Range 请求
      - 确认 seek 时间与前端通知一致
      - 继续从该位置开始流式解码
         │
         ▼
后端: 新的 chunk 到达，开始解码
      - timestamp_ms = (5292000 / 2) / 44100 * 1000 = 60000ms ✅
      - 后续 chunk 的时间戳从 60000ms 开始累计
         │
         ▼
前端: 查询 currentTimeMs = 60000
      - 后端返回正确的频谱数据
      - 动画与音乐同步 ✅
```

---

## 4. 实施步骤

### 4.1 阶段一：Rust 后端基础设施

| 步骤 | 文件 | 说明 | 依赖 |
|------|------|------|------|
| 1.1 | `src-tauri/Cargo.toml` | 添加 `symphonia`、`rustfft` 依赖 | 无 |
| 1.2 | `src-tauri/src/analyzer/mod.rs` | 核心：SpectrumBuffer + 时间戳换算 | 1.1 |
| 1.3 | `src-tauri/src/analyzer/decoder.rs` | 流式解码器（基于 symphonia） | 1.1 |
| 1.4 | `src-tauri/src/analyzer/fft.rs` | FFT 计算 + 频段划分 | 1.1 |

### 4.2 阶段二：Tauri 命令与 Proxy 集成

| 步骤 | 文件 | 说明 | 依赖 |
|------|------|------|------|
| 2.1 | `src-tauri/src/commands/audio.rs` | 新增：`get_spectrum` 和 `notify_seek` 命令 | 1.2 |
| 2.2 | `src-tauri/src/commands/mod.rs` | 导出 audio 模块 | 2.1 |
| 2.3 | `src-tauri/src/lib.rs` | 注册新命令 | 2.2 |
| 2.4 | `src-tauri/src/proxy.rs` | 流式转发 + 并行分析 + Seek 检测 | 1.2, 1.3, 1.4 |

### 4.3 阶段三：前端集成

| 步骤 | 文件 | 说明 | 依赖 |
|------|------|------|------|
| 3.1 | `features/player/hooks/useAudioSpectrum.ts` | 新增：频谱查询 Hook | 2.1 |
| 3.2 | `features/player/hooks/useAudio.ts` | 修复：会话 ID 防并发播放 + Seek 通知 | 无 |
| 3.3 | `features/player/components/ImmersiveView.tsx` | 集成频谱 + Lerp 平滑 | 3.1 |

---

## 5. 核心代码实现

### 5.1 Rust 后端代码

#### 5.1.1 Cargo.toml 依赖

```toml
[dependencies]
# 现有依赖...
symphonia = { version = "0.5", features = ["mp3", "flac", "m4a", "ogg", "wav"] }
rustfft = "6"
```

#### 5.1.2 SpectrumBuffer

```rust
// src-tauri/src/analyzer/mod.rs

use std::collections::VecDeque;
use serde::Serialize;

#[derive(Clone, Serialize, Debug)]
pub struct SpectrumFrame {
    pub timestamp_ms: u64,
    pub bass: f32,
    pub mid: f32,
    pub treble: f32,
    pub energy: f32,
}

pub struct SpectrumBuffer {
    pub frames: VecDeque<SpectrumFrame>,
    pub max_duration_ms: u64,
    pub total_samples_processed: u64,
}

impl SpectrumBuffer {
    pub fn new() -> Self {
        Self {
            frames: VecDeque::new(),
            max_duration_ms: 300_000, // 5 分钟
            total_samples_processed: 0,
        }
    }

    pub fn push_pcm_frame(&mut self, pcm_data: &[f32], sample_rate: u32, channels: u32) {
        let current_frame_samples = pcm_data.len() as u64;
        let timestamp_ms = ((self.total_samples_processed / channels as u64) as f64
            / sample_rate as f64 * 1000.0) as u64;

        self.total_samples_processed += current_frame_samples;

        let (bass, mid, treble, energy) = self.run_fft_analysis(pcm_data);

        self.frames.push_back(SpectrumFrame {
            timestamp_ms,
            bass,
            mid,
            treble,
            energy,
        });

        // 内存控制：超过最大缓存时长则丢弃尾部
        while self.frames.front()
            .map(|f| timestamp_ms - f.timestamp_ms)
            .unwrap_or(0) > self.max_duration_ms
        {
            self.frames.pop_front();
        }
    }

    pub fn find_nearest(&self, target_ms: u64) -> Option<SpectrumFrame> {
        if self.frames.is_empty() { return None; }

        match self.frames.binary_search_by_key(&target_ms, |f| f.timestamp_ms) {
            Ok(idx) => self.frames.get(idx).cloned(),
            Err(insert_idx) => {
                if insert_idx == 0 {
                    self.frames.front().cloned()
                } else if insert_idx >= self.frames.len() {
                    self.frames.back().cloned()
                } else {
                    let left = &self.frames[insert_idx - 1];
                    let right = &self.frames[insert_idx];
                    if target_ms - left.timestamp_ms < right.timestamp_ms - target_ms {
                        Some(left.clone())
                    } else {
                        Some(right.clone())
                    }
                }
            }
        }
    }

    /// Seek 操作时重置时间戳
    pub fn seek_to(&mut self, seek_time_ms: u64, sample_rate: u32, channels: u32) {
        self.frames.clear();
        self.total_samples_processed =
            (seek_time_ms as f64 / 1000.0 * sample_rate as f64 * channels as f64) as u64;
    }

    fn run_fft_analysis(&self, _data: &[f32]) -> (f32, f32, f32, f32) {
        // FFT 实现将在 fft.rs 中完成
        (0.5, 0.5, 0.5, 0.5)
    }
}
```

#### 5.1.3 Tauri 命令

```rust
// src-tauri/src/commands/audio.rs

use crate::analyzer::{SpectrumBuffer, SpectrumFrame};
use std::sync::Arc;
use tokio::sync::Mutex;

lazy_static::lazy_static! {
    static ref SPECTRUM_BUFFER: Arc<Mutex<SpectrumBuffer>> =
        Arc::new(Mutex::new(SpectrumBuffer::new()));
}

#[tauri::command]
pub async fn get_spectrum(current_time_ms: u64) -> Option<SpectrumFrame> {
    let buffer = SPECTRUM_BUFFER.lock().await;
    buffer.find_nearest(current_time_ms)
}

#[tauri::command]
pub async fn notify_seek(seek_time_ms: u64) -> Result<(), String> {
    let mut buffer = SPECTRUM_BUFFER.lock().await;
    buffer.seek_to(seek_time_ms, 44100, 2); // 假设 44.1kHz 立体声
    Ok(())
}
```

#### 5.1.4 注册命令

```rust
// src-tauri/src/lib.rs

.invoke_handler(tauri::generate_handler![
    // 现有命令...
    commands::audio::get_spectrum,
    commands::audio::notify_seek,
])
```

### 5.2 前端代码

#### 5.2.1 频谱查询 Hook

```typescript
// features/player/hooks/useAudioSpectrum.ts

import { useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';

interface AudioSpectrum {
    timestamp_ms: number;
    bass: number;
    mid: number;
    treble: number;
    energy: number;
}

export function useAudioSpectrum(
    audioRef: React.RefObject<HTMLAudioElement | null>,
    isPlaying: boolean,
    onSpectrum: (spectrum: AudioSpectrum) => void
) {
    const frameRef = useRef<number>(0);

    useEffect(() => {
        if (!isPlaying || !audioRef.current) return;

        const updateSpectrum = async () => {
            if (!audioRef.current) return;

            // 时钟前瞻补偿（15ms 补偿 IPC 通信开销）
            const latencyCompensation = 15;
            const currentTimeMs = Math.floor(audioRef.current.currentTime * 1000) + latencyCompensation;

            try {
                const spectrum = await invoke<AudioSpectrum>('get_spectrum', { currentTimeMs });
                if (spectrum) {
                    onSpectrum(spectrum);
                }
            } catch (e) {
                // 静默处理，等待后端初始化完成
            }

            frameRef.current = requestAnimationFrame(updateSpectrum);
        };

        frameRef.current = requestAnimationFrame(updateSpectrum);

        return () => {
            cancelAnimationFrame(frameRef.current);
        };
    }, [isPlaying, audioRef, onSpectrum]);
}
```

#### 5.2.2 并发播放修复 + Seek 通知

```typescript
// features/player/hooks/useAudio.ts

const playSessionRef = useRef(0);

useEffect(() => {
    if (!audioRef.current || !current) return;

    const audio = audioRef.current;
    const sessionId = ++playSessionRef.current;

    audio.pause();
    audio.src = "";

    const loadAndPlay = async () => {
        let audioUrl = current.url;

        if (!audioUrl && current.provider && current.platformId) {
            audioUrl = await getSongUrl(current.provider, current.platformId);
        }

        // 会话熔断：检查是否是最新请求
        if (playSessionRef.current !== sessionId) return;

        audio.src = toProxyUrl(audioUrl);
        audio.load();
        if (isPlaying) {
            audio.play().catch(console.error);
        }
    };

    loadAndPlay();
}, [current]);

// Seek 时通知后端重置时间戳
useEffect(() => {
    if (!audioRef.current || !isSeeking) return;

    const seekTimeMs = Math.floor(audioRef.current.currentTime * 1000);
    invoke('notify_seek', { seekTimeMs }).catch(console.error);

}, [isSeeking]);
```

#### 5.2.3 ImmersiveView 集成

```typescript
// features/player/components/ImmersiveView.tsx

const currentVisual = useRef({ bass: 0, mid: 0, treble: 0 });

// 使用频谱 Hook
useAudioSpectrum(audioRef, isPlaying, (spectrum) => {
    if (!uniformsRef.current) return;

    // Lerp 平滑处理
    const lerpFactor = 0.15;
    currentVisual.current.bass += (spectrum.bass - currentVisual.current.bass) * lerpFactor;
    currentVisual.current.mid += (spectrum.mid - currentVisual.current.mid) * lerpFactor;
    currentVisual.current.treble += (spectrum.treble - currentVisual.current.treble) * lerpFactor;

    // 更新 Three.js uniforms
    uniformsRef.current.uBass.value = currentVisual.current.bass;
    uniformsRef.current.uMid.value = currentVisual.current.mid;
    uniformsRef.current.uTreble.value = currentVisual.current.treble;
    uniformsRef.current.uEnergy.value = spectrum.energy;
});
```

---

## 6. 测试方案

### 6.1 单元测试

| 测试项 | 测试内容 | 预期结果 |
|--------|----------|----------|
| 时间戳换算 | 已知采样数和采样率 | 计算出正确的时间戳 |
| 二分查找 | 查找最近的时间戳 | 返回最接近的频谱帧 |
| 会话熔断 | 快速切换歌曲 | 只有最后一首歌播放 |
| Seek 重置 | 拖动进度条 | 时间戳正确重置 |

### 6.2 集成测试

| 测试项 | 测试内容 | 预期结果 |
|--------|----------|----------|
| 音画同步 | 播放音乐观察粒子 | 粒子随音乐踩点 |
| 并发播放 | 快速切换 10 首歌曲 | 无重叠播放 |
| Seek 操作 | 拖动进度条 | 动画立即同步新位置 |
| 内存占用 | 播放 5 分钟长歌曲 | 内存稳定在合理范围 |

### 6.3 性能测试

| 指标 | 目标值 | 测试方法 |
|------|--------|----------|
| FFT 计算延迟 | < 1ms | Rust 端计时 |
| IPC 通信延迟 | < 2ms | 前端计时 |
| 帧率 | >= 60fps | 浏览器 DevTools |

---

## 7. 注意事项与风险

### 7.1 风险识别

| 风险 | 影响 | 应对措施 |
|------|------|----------|
| 流式解码边界问题 | 音频格式不兼容 | 内部缓冲区累积，直到有完整帧才解码 |
| FFT 窗口延迟 | 动画响应滞后 | 窗口大小设为 1024（约 23ms@44.1kHz） |
| 内存占用 | 长歌曲内存爆炸 | 环形缓冲区限制最大时长（5分钟） |
| 格式兼容性 | 某些格式无法解码 | symphonia 支持主流格式，异常时 fallback |

### 7.2 已知限制

| 限制 | 说明 | 解决方案 |
|------|------|----------|
| 播放延迟 | 保持现状，不做优化 | 可接受的体验权衡 |
| 首次分析延迟 | 需要等待音频数据到达后端 | 动画延迟响应，但一旦响应即为实时 |
| Seek 操作 | 需要重置时间戳 | 通过 Tauri Command 通知后端重置 |
| 格式兼容性 | 某些格式无法解码 | symphonia 支持主流格式 |

### 7.3 后续优化方向

1. **预加载优化**：在用户 hover 歌曲时提前获取播放链接
2. **缓存优化**：将频谱数据缓存到本地文件
3. **高级分析**：节拍检测、动态 EQ、频谱可视化

---

## 文档信息

- **版本**：v1.0
- **创建日期**：2026-07-01
- **状态**：已核准，待实施
