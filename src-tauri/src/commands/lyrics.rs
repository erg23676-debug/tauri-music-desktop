use serde::{Deserialize, Serialize};

/// 歌词行
#[derive(Debug, Serialize, Deserialize)]
pub struct LyricLine {
    pub time: f64,
    pub text: String,
}

/// 网易云音乐歌词响应
#[derive(Debug, Deserialize)]
struct NeteaseLyricResponse {
    lrc: Option<NeteaseLrc>,
}

#[derive(Debug, Deserialize)]
struct NeteaseLrc {
    lyric: String,
}

/// QQ 音乐歌词响应
#[derive(Debug, Deserialize)]
struct QQLyricResponse {
    lyric: String,
}

/// 解析 LRC 格式歌词
fn parse_lrc_lyrics(lrc_content: &str) -> Vec<LyricLine> {
    let mut lyrics = Vec::new();

    for line in lrc_content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }

        // 解析时间标签 [mm:ss.xx]
        if let Some(time_end) = line.find(']') {
            let time_str = &line[1..time_end];
            let text = &line[time_end + 1..];

            if let Some(time) = parse_time(time_str) {
                let text = text.trim().to_string();
                if !text.is_empty() {
                    lyrics.push(LyricLine { time, text });
                }
            }
        }
    }

    // 按时间排序
    lyrics.sort_by(|a, b| a.time.partial_cmp(&b.time).unwrap_or(std::cmp::Ordering::Equal));

    lyrics
}

/// 解析时间字符串 mm:ss.xx
fn parse_time(time_str: &str) -> Option<f64> {
    let parts: Vec<&str> = time_str.split(':').collect();
    if parts.len() != 2 {
        return None;
    }

    let minutes: f64 = parts[0].parse().ok()?;
    let seconds: f64 = parts[1].parse().ok()?;

    Some(minutes * 60.0 + seconds)
}

/// 获取网易云音乐歌词
async fn get_netease_lyrics(platform_id: &str) -> Result<Vec<LyricLine>, String> {
    let client = reqwest::Client::new();
    let url = format!(
        "https://music.163.com/api/song/lyric?id={}&lv=1",
        platform_id
    );

    let response = client
        .get(&url)
        .header("Referer", "https://music.163.com/")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .send()
        .await
        .map_err(|e| format!("[lyrics] netease request failed: {}", e))?;

    let text = response
        .text()
        .await
        .map_err(|e| format!("[lyrics] netease response read failed: {}", e))?;

    let lyric_response: NeteaseLyricResponse =
        serde_json::from_str(&text).map_err(|e| format!("[lyrics] netease parse failed: {}", e))?;

    match lyric_response.lrc {
        Some(lrc) => Ok(parse_lrc_lyrics(&lrc.lyric)),
        None => Ok(Vec::new()),
    }
}

/// 获取 QQ 音乐歌词
async fn get_qq_lyrics(platform_id: &str) -> Result<Vec<LyricLine>, String> {
    let client = reqwest::Client::new();
    let url = format!(
        "https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid={}&format=json&nobase64=1",
        platform_id
    );

    let response = client
        .get(&url)
        .header("Referer", "https://y.qq.com/")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .send()
        .await
        .map_err(|e| format!("[lyrics] qq request failed: {}", e))?;

    let text = response
        .text()
        .await
        .map_err(|e| format!("[lyrics] qq response read failed: {}", e))?;

    let lyric_response: QQLyricResponse =
        serde_json::from_str(&text).map_err(|e| format!("[lyrics] qq parse failed: {}", e))?;

    Ok(parse_lrc_lyrics(&lyric_response.lyric))
}

/// 获取歌词命令
#[tauri::command]
pub async fn get_lyrics(provider: String, platform_id: String) -> Result<Vec<LyricLine>, String> {
    match provider.as_str() {
        "netease" => get_netease_lyrics(&platform_id).await,
        "qq" => get_qq_lyrics(&platform_id).await,
        _ => Err(format!("[lyrics] unsupported provider: {}", provider)),
    }
}
