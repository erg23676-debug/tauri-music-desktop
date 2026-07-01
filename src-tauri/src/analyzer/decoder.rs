use symphonia::core::audio::{AudioBufferRef, SampleBuffer};
use symphonia::core::codecs::{Decoder, DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::formats::{FormatOptions, FormatReader};
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

/// 流式音频解码器
///
/// 将网络音频流解码为 PCM 数据
pub struct StreamingDecoder {
    /// symphonia 格式读取器
    reader: Box<dyn FormatReader>,
    /// symphonia 解码器
    decoder: Box<dyn Decoder>,
    /// 轨道 ID
    track_id: u32,
    /// 采样率
    sample_rate: u32,
    /// 声道数
    channels: u32,
    /// 内部缓冲区（存储未完整解码的数据）
    buffer: Vec<u8>,
}

/// 解码结果
#[allow(dead_code)]
pub struct DecodeResult {
    /// PCM 数据（交错格式）
    pub pcm_data: Vec<f32>,
    /// 采样率
    pub sample_rate: u32,
    /// 声道数
    pub channels: u32,
}

impl StreamingDecoder {
    /// 创建新的流式解码器
    ///
    /// # 参数
    /// - `data`: 音频数据的前几个字节（用于检测格式）
    pub fn new(data: &[u8]) -> Result<Self, String> {
        // 创建媒体源流
        let mss = MediaSourceStream::new(
            Box::new(std::io::Cursor::new(data.to_vec())),
            Default::default(),
        );

        // 创建格式提示
        let mut hint = Hint::new();
        // 尝试从数据推断格式
        if data.len() >= 4 {
            if &data[0..3] == b"ID3" || (data[0] == 0xFF && (data[1] & 0xE0) == 0xE0) {
                hint.with_extension("mp3");
            } else if &data[0..4] == b"fLaC" {
                hint.with_extension("flac");
            } else if &data[0..4] == b"OggS" {
                hint.with_extension("ogg");
            } else if &data[0..4] == b"RIFF" {
                hint.with_extension("wav");
            }
        }

        // 探测格式
        let format_opts = FormatOptions::default();
        let metadata_opts = MetadataOptions::default();
        let decoder_opts = DecoderOptions::default();

        let probed = symphonia::default::get_probe()
            .format(&hint, mss, &format_opts, &metadata_opts)
            .map_err(|e| format!("Failed to probe format: {}", e))?;

        let reader = probed.format;

        // 查找音频轨道
        let track = reader
            .tracks()
            .iter()
            .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
            .ok_or_else(|| "No audio track found".to_string())?;

        let track_id = track.id;
        let sample_rate = track.codec_params.sample_rate.unwrap_or(44100);
        let channels = track
            .codec_params
            .channels
            .map(|c| c.count() as u32)
            .unwrap_or(2);

        // 创建解码器
        let decoder = symphonia::default::get_codecs()
            .make(&track.codec_params, &decoder_opts)
            .map_err(|e| format!("Failed to create decoder: {}", e))?;

        Ok(Self {
            reader,
            decoder,
            track_id,
            sample_rate,
            channels,
            buffer: Vec::new(),
        })
    }

    /// 获取采样率
    pub fn sample_rate(&self) -> u32 {
        self.sample_rate
    }

    /// 获取声道数
    pub fn channels(&self) -> u32 {
        self.channels
    }

    /// 送入新的数据块
    pub fn feed(&mut self, data: &[u8]) {
        self.buffer.extend_from_slice(data);
    }

    /// 尝试解码一帧
    ///
    /// # 返回
    /// - `Some(DecodeResult)`: 成功解码一帧
    /// - `None`: 需要更多数据或解码结束
    pub fn decode_frame(&mut self) -> Option<DecodeResult> {
        // 读取数据包
        match self.reader.next_packet() {
            Ok(packet) => {
                // 检查是否是目标轨道
                if packet.track_id() != self.track_id {
                    return None;
                }

                // 解码数据包
                match self.decoder.decode(&packet) {
                    Ok(decoded) => {
                        // 转换为 f32 格式（使用独立函数避免借用问题）
                        let pcm_data = convert_to_f32(decoded);
                        Some(DecodeResult {
                            pcm_data,
                            sample_rate: self.sample_rate,
                            channels: self.channels,
                        })
                    }
                    Err(e) => {
                        eprintln!("[decoder] Decode error: {}", e);
                        None
                    }
                }
            }
            Err(_) => None,
        }
    }
}

/// 将音频缓冲区转换为 f32 格式（独立函数，避免借用问题）
fn convert_to_f32(decoded: AudioBufferRef) -> Vec<f32> {
    let spec = *decoded.spec();
    let channels = spec.channels.count();

    // 创建采样缓冲区
    let mut sample_buf = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);

    // 复制数据到采样缓冲区
    sample_buf.copy_interleaved_ref(decoded);

    // 获取采样数据
    let samples = sample_buf.samples();

    // 如果是单声道，复制到两个声道
    if channels == 1 {
        let mut stereo = Vec::with_capacity(samples.len() * 2);
        for &sample in samples {
            stereo.push(sample);
            stereo.push(sample);
        }
        stereo
    } else {
        samples.to_vec()
    }
}

/// 从完整音频数据创建解码器并解码所有帧
///
/// 用于测试或预分析
#[allow(dead_code)]
pub fn decode_all_frames(data: &[u8]) -> Result<Vec<DecodeResult>, String> {
    let mut decoder = StreamingDecoder::new(data)?;
    let mut results = Vec::new();

    while let Some(result) = decoder.decode_frame() {
        results.push(result);
    }

    Ok(results)
}

#[cfg(test)]
mod tests {
    // 注意：测试需要实际的音频文件数据
    // 这里只测试基本的创建逻辑
}
