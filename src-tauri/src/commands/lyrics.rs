use serde::{Deserialize, Serialize};

/// 歌词字
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LyricWord {
    /// 开始时间（秒）
    pub t: f64,
    /// 持续时间（秒）
    pub d: f64,
    /// 文本
    pub text: String,
    /// 起始字符索引
    pub c0: usize,
    /// 结束字符索引
    pub c1: usize,
}

/// 歌词行
#[derive(Debug, Serialize, Deserialize)]
pub struct LyricLine {
    pub time: f64,
    pub text: String,
    /// 持续时间（秒）
    #[serde(default)]
    pub duration: f64,
    /// 逐字数据
    #[serde(default)]
    pub words: Vec<LyricWord>,
    /// 字符总数
    #[serde(default)]
    pub char_count: usize,
}

/// 网易云音乐歌词响应
#[derive(Debug, Deserialize)]
struct NeteaseLyricResponse {
    lrc: Option<NeteaseLrc>,
    #[serde(default)]
    #[allow(dead_code)]
    klyric: Option<NeteaseLrc>,
    #[serde(default)]
    yrc: Option<NeteaseLrc>,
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

        // 解析 JSON 格式行（作词/作曲等元数据）
        if line.starts_with('{') {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(line) {
                let time_ms = json.get("t").and_then(|v| v.as_f64()).unwrap_or(0.0);
                if let Some(c) = json.get("c").and_then(|v| v.as_array()) {
                    let text: String = c.iter()
                        .filter_map(|item| item.get("tx").and_then(|v| v.as_str()))
                        .collect();
                    let text = text.trim().to_string();
                    if !text.is_empty() {
                        let char_count = text.len(); // 使用字节长度
                        lyrics.push(LyricLine {
                            time: time_ms / 1000.0,
                            text,
                            duration: 2.0,
                            words: Vec::new(),
                            char_count,
                        });
                    }
                }
            }
            continue;
        }

        // 解析时间标签 [mm:ss.xx]
        if let Some(time_end) = line.find(']') {
            let time_str = &line[1..time_end];
            let text = &line[time_end + 1..];

            if let Some(time) = parse_time(time_str) {
                let text = text.trim().to_string();
                if !text.is_empty() {
                    let char_count = text.len(); // 使用字节长度
                    lyrics.push(LyricLine {
                        time,
                        text,
                        duration: 0.0,
                        words: Vec::new(),
                        char_count,
                    });
                }
            }
        }
    }

    // 按时间排序
    lyrics.sort_by(|a, b| a.time.partial_cmp(&b.time).unwrap_or(std::cmp::Ordering::Equal));

    // 计算每行的持续时间
    for i in 0..lyrics.len() {
        if lyrics[i].duration <= 0.0 {
            if i + 1 < lyrics.len() {
                lyrics[i].duration = lyrics[i + 1].time - lyrics[i].time;
            } else {
                lyrics[i].duration = 5.0; // 最后一行默认 5 秒
            }
        }
    }

    lyrics
}

/// 解析 YRC 格式逐字歌词
fn parse_yrc_lyrics(yrc_content: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();

    for line in yrc_content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }

        // 解析 JSON 格式行（作词/作曲等元数据）
        if line.starts_with('{') {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(line) {
                let time_ms = json.get("t").and_then(|v| v.as_f64()).unwrap_or(0.0);
                if let Some(c) = json.get("c").and_then(|v| v.as_array()) {
                    let text: String = c.iter()
                        .filter_map(|item| item.get("tx").and_then(|v| v.as_str()))
                        .collect();
                    let text = text.trim().to_string();
                    if !text.is_empty() {
                        let char_count = text.chars().count();
                        lines.push(LyricLine {
                            time: time_ms / 1000.0,
                            text,
                            duration: 2.0,
                            words: Vec::new(),
                            char_count,
                        });
                    }
                }
            }
            continue;
        }

        // 解析行: [行开始时间ms,行持续时间ms]
        if line.starts_with('[') {
            if let Some(bracket_end) = line.find(']') {
                let header = &line[1..bracket_end];
                let body = &line[bracket_end + 1..];

                let parts: Vec<&str> = header.split(',').collect();
                if parts.len() >= 2 {
                    let line_start_ms: f64 = parts[0].parse().unwrap_or(0.0);
                    let line_dur_ms: f64 = parts[1].parse().unwrap_or(0.0);

                    let line_start = line_start_ms / 1000.0;
                    let line_dur = line_dur_ms / 1000.0;

                    // 解析逐字数据: (字开始时间ms,字持续时间ms,0)字文本
                    let mut words = Vec::new();
                    let mut full_text = String::new();
                    let reg = regex::Regex::new(r"\((\d+),(\d+),\d+\)([^()]*)").unwrap();

                    for cap in reg.captures_iter(body) {
                        let raw_start: f64 = cap[1].parse().unwrap_or(0.0);
                        let raw_dur: f64 = cap[2].parse().unwrap_or(0.0);
                        let txt = cap[3].trim();

                        if txt.is_empty() {
                            continue;
                        }

                        let abs_start_ms = if raw_start >= line_start_ms - 500.0 {
                            raw_start
                        } else {
                            line_start_ms + raw_start
                        };

                        let c0 = full_text.len();
                        full_text.push_str(txt);
                        let c1 = full_text.len();

                        words.push(LyricWord {
                            t: abs_start_ms / 1000.0,
                            d: (raw_dur / 1000.0).max(0.06),
                            text: txt.to_string(),
                            c0,
                            c1,
                        });
                    }

                    // 如果没有逐字数据，使用整行文本
                    if full_text.is_empty() {
                        full_text = body
                            .to_string()
                            .replace(|c: char| c == '(' || c == ')', "")
                            .split_whitespace()
                            .collect::<Vec<&str>>()
                            .join(" ");
                    }

                    let full_text = full_text.trim().to_string();
                    if !full_text.is_empty() {
                        // char_count 使用字节长度，因为 c0/c1 是字节索引
                        let char_count = full_text.len();

                        // 调整 word 的字符索引
                        let leading = full_text.len() - full_text.trim_start().len();
                        let trimmed_text = full_text.trim().to_string();

                        let adjusted_words: Vec<LyricWord> = words
                            .iter()
                            .filter_map(|w| {
                                let c0 = w.c0.saturating_sub(leading);
                                let c1 = w.c1.saturating_sub(leading);
                                if c1 > c0 && c1 <= trimmed_text.len() {
                                    Some(LyricWord {
                                        t: w.t,
                                        d: w.d,
                                        text: w.text.clone(),
                                        c0,
                                        c1,
                                    })
                                } else {
                                    None
                                }
                            })
                            .collect();

                        lines.push(LyricLine {
                            time: line_start,
                            text: trimmed_text,
                            duration: line_dur,
                            words: adjusted_words,
                            char_count,
                        });
                    }
                }
            }
        }
    }

    // 按时间排序
    lines.sort_by(|a, b| a.time.partial_cmp(&b.time).unwrap_or(std::cmp::Ordering::Equal));

    // 计算每行的持续时间（如果没有）
    for i in 0..lines.len() {
        if lines[i].duration <= 0.0 {
            if i + 1 < lines.len() {
                lines[i].duration = lines[i + 1].time - lines[i].time;
            } else {
                lines[i].duration = 5.0;
            }
        }
    }

    lines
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

    // 优先使用新版歌词 API（包含逐字歌词）
    let url = format!(
        "https://music.163.com/api/song/lyric/v1?id={}&cp=false&tv=0&lv=0&rv=0&kv=0&yv=0&ytv=0&yrv=0",
        platform_id
    );

    eprintln!("[lyrics] 请求网易云歌词 (v1): {}", url);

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

    // 打印原始响应（调试用）
    eprintln!("[lyrics] 响应长度: {} 字节", text.len());
    eprintln!("[lyrics] 原始响应前 500 字符: {}", &text[..text.len().min(500)]);

    let lyric_response: NeteaseLyricResponse =
        serde_json::from_str(&text).map_err(|e| format!("[lyrics] netease parse failed: {}", e))?;

    // 打印解析结果
    eprintln!("[lyrics] lrc 存在: {}", lyric_response.lrc.is_some());
    eprintln!("[lyrics] yrc 存在: {}", lyric_response.yrc.is_some());

    // 优先使用逐字歌词 (yrc)
    if let Some(yrc) = lyric_response.yrc {
        if !yrc.lyric.is_empty() {
            eprintln!("[lyrics] 使用逐字歌词 (yrc), 长度: {} 字节", yrc.lyric.len());
            // 打印前几行 YRC 内容
            for (i, line) in yrc.lyric.lines().take(3).enumerate() {
                eprintln!("[lyrics] YRC 第 {} 行: {}", i, line);
            }
            let lyrics = parse_yrc_lyrics(&yrc.lyric);
            eprintln!("[lyrics] 解析到 {} 行歌词", lyrics.len());
            if let Some(first) = lyrics.first() {
                eprintln!("[lyrics] 第一行: time={:.2}, text={}, words={}", first.time, first.text, first.words.len());
                for (i, word) in first.words.iter().take(5).enumerate() {
                    eprintln!("[lyrics]   word[{}]: t={:.2}, d={:.2}, text={}, c0={}, c1={}", i, word.t, word.d, word.text, word.c0, word.c1);
                }
            }
            return Ok(lyrics);
        }
    }

    // 回退到普通歌词 (lrc)
    match lyric_response.lrc {
        Some(lrc) => {
            eprintln!("[lyrics] 使用普通歌词 (lrc), 长度: {} 字节", lrc.lyric.len());
            let lyrics = parse_lrc_lyrics(&lrc.lyric);
            eprintln!("[lyrics] 解析到 {} 行歌词", lyrics.len());
            Ok(lyrics)
        }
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
