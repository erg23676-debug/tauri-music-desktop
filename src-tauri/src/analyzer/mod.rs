pub mod decoder;
pub mod fft;

use std::collections::VecDeque;
use serde::Serialize;
use std::sync::Arc;
use tokio::sync::Mutex;

/// 频谱数据帧
#[derive(Clone, Serialize, Debug)]
pub struct SpectrumFrame {
    /// 时间戳（毫秒）
    pub timestamp_ms: u64,
    /// 低频能量 (0.0 - 1.0)
    pub bass: f32,
    /// 中频能量 (0.0 - 1.0)
    pub mid: f32,
    /// 高频能量 (0.0 - 1.0)
    pub treble: f32,
    /// 整体能量 (0.0 - 1.0)
    pub energy: f32,
}

/// 频谱缓冲区
///
/// 存储按时间戳索引的频谱数据，支持二分查找
pub struct SpectrumBuffer {
    /// 频谱数据队列（按时间戳升序）
    pub frames: VecDeque<SpectrumFrame>,
    /// 最大缓存时长（毫秒）
    pub max_duration_ms: u64,
    /// 累计处理的采样点数（用于时间戳换算）
    pub total_samples_processed: u64,
    /// 采样率
    pub sample_rate: u32,
    /// 声道数
    pub channels: u32,
    /// FFT 分析器
    pub fft_analyzer: fft::FftAnalyzer,
}

impl SpectrumBuffer {
    pub fn new() -> Self {
        Self {
            frames: VecDeque::new(),
            max_duration_ms: 300_000, // 5 分钟
            total_samples_processed: 0,
            sample_rate: 44100,
            channels: 2,
            fft_analyzer: fft::FftAnalyzer::new(1024),
        }
    }

    /// 设置音频参数
    pub fn set_audio_params(&mut self, sample_rate: u32, channels: u32) {
        self.sample_rate = sample_rate;
        self.channels = channels;
    }

    /// 推入 PCM 数据并进行 FFT 分析
    ///
    /// # 参数
    /// - `pcm_data`: PCM 采样数据（交错格式，如立体声为 [L, R, L, R, ...]）
    pub fn push_pcm_frame(&mut self, pcm_data: &[f32]) {
        if pcm_data.is_empty() || self.sample_rate == 0 || self.channels == 0 {
            return;
        }

        let current_frame_samples = pcm_data.len() as u64;

        // 时间戳换算：timestamp_ms = (累计采样数 / 声道数) / 采样率 * 1000
        let timestamp_ms = ((self.total_samples_processed / self.channels as u64) as f64
            / self.sample_rate as f64
            * 1000.0) as u64;

        // 更新累计采样数
        self.total_samples_processed += current_frame_samples;

        // 进行 FFT 分析
        let (bass, mid, treble, energy) = self.fft_analyzer.analyze(pcm_data, self.channels);

        // 压入队列
        self.frames.push_back(SpectrumFrame {
            timestamp_ms,
            bass,
            mid,
            treble,
            energy,
        });

        // 内存控制：超过最大缓存时长则丢弃尾部
        while let Some(front) = self.frames.front() {
            if timestamp_ms.saturating_sub(front.timestamp_ms) > self.max_duration_ms {
                self.frames.pop_front();
            } else {
                break;
            }
        }
    }

    /// 查找最接近目标时间戳的频谱帧
    ///
    /// # 参数
    /// - `target_ms`: 目标时间戳（毫秒）
    ///
    /// # 返回
    /// 最接近的频谱帧，如果缓冲区为空则返回 None
    pub fn find_nearest(&self, target_ms: u64) -> Option<SpectrumFrame> {
        if self.frames.is_empty() {
            return None;
        }

        // 二分查找
        let result = self.frames.binary_search_by_key(&target_ms, |f| f.timestamp_ms);

        match result {
            Ok(idx) => self.frames.get(idx).cloned(),
            Err(insert_idx) => {
                if insert_idx == 0 {
                    // 目标时间戳在第一个帧之前
                    self.frames.front().cloned()
                } else if insert_idx >= self.frames.len() {
                    // 目标时间戳在最后一个帧之后
                    self.frames.back().cloned()
                } else {
                    // 在两个帧之间，选择最近的
                    let left = &self.frames[insert_idx - 1];
                    let right = &self.frames[insert_idx];
                    if target_ms.saturating_sub(left.timestamp_ms)
                        < right.timestamp_ms.saturating_sub(target_ms)
                    {
                        Some(left.clone())
                    } else {
                        Some(right.clone())
                    }
                }
            }
        }
    }

    /// Seek 操作时重置时间戳
    ///
    /// # 参数
    /// - `seek_time_ms`: seek 到的时间点（毫秒）
    pub fn seek_to(&mut self, seek_time_ms: u64) {
        // 清空旧的频谱数据
        self.frames.clear();

        // 重置累计采样数，使其与 seek 时间对齐
        // total_samples = (seek_time_ms / 1000) * sample_rate * channels
        self.total_samples_processed =
            (seek_time_ms as f64 / 1000.0 * self.sample_rate as f64 * self.channels as f64)
                as u64;

        println!(
            "[analyzer] Seek to {}ms, reset total_samples to {}",
            seek_time_ms, self.total_samples_processed
        );
    }

    /// 获取当前缓冲区中的帧数
    #[allow(dead_code)]
    pub fn len(&self) -> usize {
        self.frames.len()
    }

    /// 缓冲区是否为空
    #[allow(dead_code)]
    pub fn is_empty(&self) -> bool {
        self.frames.is_empty()
    }
}

lazy_static::lazy_static! {
    pub static ref SPECTRUM_BUFFER: Arc<Mutex<SpectrumBuffer>> =
        Arc::new(Mutex::new(SpectrumBuffer::new()));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_timestamp_calculation() {
        let mut buffer = SpectrumBuffer::new();
        buffer.set_audio_params(44100, 2);

        // 1 秒的立体声数据 = 44100 * 2 = 88200 个采样点
        let pcm = vec![0.0f32; 88200];
        buffer.push_pcm_frame(&pcm);

        assert_eq!(buffer.len(), 1);
        let frame = buffer.find_nearest(0).unwrap();
        assert_eq!(frame.timestamp_ms, 0); // 第一帧从 0ms 开始
    }

    #[test]
    fn test_find_nearest() {
        let mut buffer = SpectrumBuffer::new();
        buffer.set_audio_params(44100, 2);

        // 添加几个帧
        for i in 0..5 {
            let pcm = vec![0.0f32; 88200]; // 每帧 1 秒
            buffer.push_pcm_frame(&pcm);
        }

        // 查找 2500ms（应该返回第 3 帧，时间戳为 2000ms）
        let frame = buffer.find_nearest(2500).unwrap();
        assert_eq!(frame.timestamp_ms, 2000);
    }

    #[test]
    fn test_seek_to() {
        let mut buffer = SpectrumBuffer::new();
        buffer.set_audio_params(44100, 2);

        // 添加一些数据
        let pcm = vec![0.0f32; 88200];
        buffer.push_pcm_frame(&pcm);

        // Seek 到 60 秒
        buffer.seek_to(60000);

        assert!(buffer.is_empty());
        assert_eq!(buffer.total_samples_processed, 60000 / 1000 * 44100 * 2);
    }
}
