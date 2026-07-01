use crate::analyzer::{SpectrumFrame, SPECTRUM_BUFFER};

/// 获取当前时间点的频谱数据
///
/// 前端每帧调用此命令，传入当前播放时间（毫秒），
/// 后端返回最接近该时间点的频谱数据。
///
/// # 参数
/// - `current_time_ms`: 当前播放时间（毫秒）
///
/// # 返回
/// 频谱数据帧，如果缓冲区为空则返回 None
#[tauri::command]
pub async fn get_spectrum(current_time_ms: u64) -> Option<SpectrumFrame> {
    let buffer = SPECTRUM_BUFFER.lock().await;
    let result = buffer.find_nearest(current_time_ms);
    if result.is_none() {
        static mut LOG_COUNT: u32 = 0;
        unsafe {
            LOG_COUNT += 1;
            if LOG_COUNT <= 5 || LOG_COUNT % 100 == 0 {
                eprintln!("[get_spectrum] 缓冲区为空，当前帧数: {}", buffer.len());
            }
        }
    }
    result
}

/// 通知后端 Seek 操作
///
/// 当用户拖动进度条时，前端调用此命令通知后端重置时间戳，
/// 确保后续的 FFT 分析时间戳与新的播放位置对齐。
///
/// # 参数
/// - `seek_time_ms`: seek 到的时间点（毫秒）
#[tauri::command]
pub async fn notify_seek(seek_time_ms: u64) -> Result<(), String> {
    let mut buffer = SPECTRUM_BUFFER.lock().await;
    buffer.seek_to(seek_time_ms);
    Ok(())
}

/// 重置频谱缓冲区
///
/// 切换歌曲时调用，清空旧的频谱数据。
#[tauri::command]
pub async fn reset_spectrum() -> Result<(), String> {
    let mut buffer = SPECTRUM_BUFFER.lock().await;
    *buffer = crate::analyzer::SpectrumBuffer::new();
    Ok(())
}
