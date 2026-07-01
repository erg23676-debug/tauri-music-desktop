use rustfft::{num_complex::Complex, FftPlanner};
use std::sync::Arc;

/// FFT 分析器
///
/// 对 PCM 数据进行 FFT 计算，提取 bass/mid/treble 频段能量
pub struct FftAnalyzer {
    /// FFT 大小（采样点数）
    fft_size: usize,
    /// FFT 算法实例
    fft: Arc<dyn rustfft::Fft<f32>>,
    /// 指数平滑后的频谱数据
    smoothed: SmoothedSpectrum,
}

/// 平滑后的频谱数据
#[derive(Clone, Debug)]
struct SmoothedSpectrum {
    bass: f32,
    mid: f32,
    treble: f32,
    energy: f32,
}

impl SmoothedSpectrum {
    fn new() -> Self {
        Self {
            bass: 0.0,
            mid: 0.0,
            treble: 0.0,
            energy: 0.0,
        }
    }

    /// 指数平滑更新
    fn update(&mut self, new_bass: f32, new_mid: f32, new_treble: f32, new_energy: f32) {
        let smoothing = 0.8; // 保留 80% 的历史数据
        self.bass = self.bass * smoothing + new_bass * (1.0 - smoothing);
        self.mid = self.mid * smoothing + new_mid * (1.0 - smoothing);
        self.treble = self.treble * smoothing + new_treble * (1.0 - smoothing);
        self.energy = self.energy * smoothing + new_energy * (1.0 - smoothing);
    }
}

impl FftAnalyzer {
    /// 创建新的 FFT 分析器
    ///
    /// # 参数
    /// - `fft_size`: FFT 大小，通常是 2 的幂（如 512, 1024, 2048）
    pub fn new(fft_size: usize) -> Self {
        let mut planner = FftPlanner::<f32>::new();
        let fft = planner.plan_fft_forward(fft_size);

        Self {
            fft_size,
            fft,
            smoothed: SmoothedSpectrum::new(),
        }
    }

    /// 分析 PCM 数据，返回 (bass, mid, treble, energy)
    ///
    /// # 参数
    /// - `pcm_data`: PCM 采样数据（交错格式）
    /// - `channels`: 声道数
    ///
    /// # 返回
    /// (bass, mid, treble, energy)，每个值都在 0.0 - 1.0 之间
    pub fn analyze(&mut self, pcm_data: &[f32], channels: u32) -> (f32, f32, f32, f32) {
        if pcm_data.is_empty() || channels == 0 {
            return (0.0, 0.0, 0.0, 0.0);
        }

        // 转换为单声道（取平均值）
        let mono_data = self.to_mono(pcm_data, channels);

        // 如果数据不足 fft_size，补零
        let mut buffer: Vec<Complex<f32>> = Vec::with_capacity(self.fft_size);
        for (i, &sample) in mono_data.iter().enumerate() {
            if i >= self.fft_size {
                break;
            }
            buffer.push(Complex::new(sample, 0.0));
        }
        // 补零
        while buffer.len() < self.fft_size {
            buffer.push(Complex::new(0.0, 0.0));
        }

        // 执行 FFT
        self.fft.process(&mut buffer);

        // 计算频谱能量
        let spectrum = self.compute_magnitude(&buffer);

        // 划分频段
        let (bass, mid, treble, energy) = self.split_bands(&spectrum);

        // 指数平滑
        self.smoothed.update(bass, mid, treble, energy);

        (
            self.smoothed.bass,
            self.smoothed.mid,
            self.smoothed.treble,
            self.smoothed.energy,
        )
    }

    /// 转换为单声道
    fn to_mono(&self, pcm_data: &[f32], channels: u32) -> Vec<f32> {
        if channels == 1 {
            return pcm_data.to_vec();
        }

        let channels = channels as usize;
        let frames = pcm_data.len() / channels;
        let mut mono = Vec::with_capacity(frames);

        for i in 0..frames {
            let mut sum = 0.0;
            for ch in 0..channels {
                sum += pcm_data[i * channels + ch];
            }
            mono.push(sum / channels as f32);
        }

        mono
    }

    /// 计算 FFT 结果的幅度谱
    fn compute_magnitude(&self, buffer: &[Complex<f32>]) -> Vec<f32> {
        // 只取前半部分（奈奎斯特频率）
        let half = buffer.len() / 2;
        buffer[..half]
            .iter()
            .map(|c| (c.re * c.re + c.im * c.im).sqrt())
            .collect()
    }

    /// 划分频段并归一化
    ///
    /// 频段划分（基于 44.1kHz 采样率）：
    /// - Bass: 20-250Hz
    /// - Mid: 250-4000Hz
    /// - Treble: 4000-20000Hz
    fn split_bands(&self, spectrum: &[f32]) -> (f32, f32, f32, f32) {
        let len = spectrum.len();
        if len == 0 {
            return (0.0, 0.0, 0.0, 0.0);
        }

        // 频率分辨率 = 采样率 / FFT 大小
        // 假设采样率为 44100Hz，FFT 大小为 1024
        // 频率分辨率 ≈ 43Hz
        let sample_rate = 44100.0;
        let freq_resolution = sample_rate / self.fft_size as f32;

        // 计算各频段的 bin 范围
        let bass_start = (20.0 / freq_resolution) as usize;
        let bass_end = (250.0 / freq_resolution) as usize;
        let mid_start = bass_end;
        let mid_end = (4000.0 / freq_resolution) as usize;
        let treble_start = mid_end;
        let treble_end = (20000.0 / freq_resolution) as usize;

        // 确保不越界
        let bass_end = bass_end.min(len);
        let mid_end = mid_end.min(len);
        let treble_end = treble_end.min(len);

        // 计算各频段的平均能量
        let bass = self.average_energy(&spectrum[bass_start..bass_end]);
        let mid = self.average_energy(&spectrum[mid_start..mid_end]);
        let treble = self.average_energy(&spectrum[treble_start..treble_end]);

        // 计算整体能量
        let energy = self.average_energy(&spectrum[..len.min(treble_end)]);

        // 归一化到 0.0 - 1.0
        // 使用非线性映射，使低能量时更敏感
        let bass = self.normalize(bass);
        let mid = self.normalize(mid);
        let treble = self.normalize(treble);
        let energy = self.normalize(energy);

        (bass, mid, treble, energy)
    }

    /// 计算平均能量
    fn average_energy(&self, data: &[f32]) -> f32 {
        if data.is_empty() {
            return 0.0;
        }
        let sum: f32 = data.iter().sum();
        sum / data.len() as f32
    }

    /// 归一化能量值到 0.0 - 1.0
    ///
    /// 使用非线性映射，使低能量时更敏感
    fn normalize(&self, energy: f32) -> f32 {
        // 使用 sigmoid 函数进行非线性映射
        // 调整参数使输出范围更合适
        let scaled = energy * 0.01; // 缩放因子，根据实际音频数据调整
        let normalized = 1.0 / (1.0 + (-scaled).exp());
        normalized.clamp(0.0, 1.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_fft_analyzer() {
        let mut analyzer = FftAnalyzer::new(1024);

        // 创建一个简单的测试信号（正弦波）
        let sample_rate = 44100.0;
        let freq = 440.0; // A4 音符
        let duration = 1024.0 / sample_rate;
        let samples: Vec<f32> = (0..1024)
            .map(|i| {
                let t = i as f32 / sample_rate;
                (2.0 * std::f32::consts::PI * freq * t).sin()
            })
            .collect();

        let (bass, mid, treble, energy) = analyzer.analyze(&samples, 1);

        // 440Hz 应该主要在 mid 频段
        assert!(mid > bass, "mid should be greater than bass");
        assert!(mid > treble, "mid should be greater than treble");
        assert!(energy > 0.0, "energy should be positive");
    }

    #[test]
    fn test_to_mono() {
        let analyzer = FftAnalyzer::new(1024);

        // 立体声数据 [L, R, L, R, ...]
        let stereo = vec![1.0, 0.5, 0.8, 0.2];
        let mono = analyzer.to_mono(&stereo, 2);

        assert_eq!(mono.len(), 2);
        assert!((mono[0] - 0.75).abs() < 0.001); // (1.0 + 0.5) / 2
        assert!((mono[1] - 0.5).abs() < 0.001); // (0.8 + 0.2) / 2
    }
}
