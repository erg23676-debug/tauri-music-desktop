//! QQ 音乐播放链接 + 播放限制分类。

use crate::api::{build_client, DEFAULT_USER_AGENT, PlaybackRestriction, SongUrlResult};
use crate::utils::logger;
use super::{QQ_QUALITY_CANDIDATES, REFERER, MODULE};

/// 根据 QQ Cookie 提取 uin（用于播放链接请求中的 uin 字段）
pub fn uin_from_cookie(cookie: &str) -> String {
    for part in cookie.split(';') {
        let trimmed = part.trim();
        if let Some((key, value)) = trimmed.split_once('=') {
            let key = key.trim();
            let value = value.trim();
            if key == "uin" || key == "qqmusic_uin" || key == "p_uin" {
                let num: String = value.chars().filter(|c| c.is_ascii_digit()).collect();
                if !num.is_empty() {
                    return num;
                }
            }
        }
    }
    String::new()
}

/// 获取 QQ 音乐播放链接（结构化结果）
pub async fn get_song_url(song_mid: &str, cookie: &str) -> Result<SongUrlResult, String> {
    let url = "https://u.y.qq.com/cgi-bin/musicu.fcg";
    let uin = uin_from_cookie(cookie);

    for (prefix, ext, _quality_label) in QQ_QUALITY_CANDIDATES {
        let req_body = serde_json::json!({
            "req_0": {
                "module": "vkey.GetVkeyServer",
                "method": "CgiGetVkey",
                "param": {
                    "guid": "10000",
                    "songmid": [song_mid],
                    "songtype": [0],
                    "uin": if uin.is_empty() { "0".to_string() } else { uin.clone() },
                    "loginflag": if uin.is_empty() { 0 } else { 1 },
                    "platform": "20",
                    "filename": [format!("{}{}{}", prefix, song_mid, ext)]
                }
            }
        });

        logger::api_request(MODULE, "POST", url, &[]);

        let client = build_client(MODULE)?;
        let mut request = client
            .post(url)
            .header("Referer", REFERER)
            .header("User-Agent", DEFAULT_USER_AGENT)
            .header("Content-Type", "application/json")
            .json(&req_body);

        if !cookie.is_empty() {
            request = request.header("Cookie", cookie);
        }

        let response = request
            .send()
            .await
            .map_err(|e| format!("[{}] 请求失败: {}", MODULE, e))?;

        let status = response.status().as_u16();
        let body = response
            .text()
            .await
            .map_err(|e| format!("[{}] 读取响应失败: {}", MODULE, e))?;

        logger::api_response(MODULE, status, &body);

        let json: serde_json::Value = serde_json::from_str(&body)
            .map_err(|e| format!("[{}] 解析 JSON 失败: {}", MODULE, e))?;

        let purl = json
            .get("req_0")
            .and_then(|v| v.get("data"))
            .and_then(|v| v.get("midurlinfo"))
            .and_then(|v| v.as_array())
            .and_then(|arr| arr.first())
            .and_then(|v| v.get("purl"))
            .and_then(|v| v.as_str())
            .unwrap_or("");

        if !purl.is_empty() {
            let sip = json
                .get("req_0")
                .and_then(|v| v.get("data"))
                .and_then(|v| v.get("sip"))
                .and_then(|v| v.as_array())
                .and_then(|arr| arr.first())
                .and_then(|v| v.as_str())
                .unwrap_or("https://dl.stream.qqmusic.qq.com/");

            return Ok(SongUrlResult {
                url: format!("{}{}", sip, purl),
                success: true,
                restriction: None,
            });
        }
    }

    // 所有质量档位均无 purl，判断限制类型
    let restriction = classify_playback_restriction(cookie);
    Ok(SongUrlResult {
        url: String::new(),
        success: false,
        restriction: Some(restriction),
    })
}

/// QQ 播放限制分类
/// 对应原 server.js 的 classifyQQPlaybackRestriction
pub fn classify_playback_restriction(cookie: &str) -> PlaybackRestriction {
    let has_uin = !uin_from_cookie(cookie).is_empty();
    let has_key = cookie.contains("qm_keyst=")
        || cookie.contains("qqmusic_key=")
        || cookie.contains("music_key=");

    if !has_uin || !has_key {
        return PlaybackRestriction {
            category: "login_required".to_string(),
            action: "login".to_string(),
            message: "未登录 QQ 音乐，请先登录".to_string(),
            provider: "qq".to_string(),
        };
    }

    // 已登录但仍无法获取：通常为版权/付费限制
    PlaybackRestriction {
        category: "copyright_unavailable".to_string(),
        action: "switch_source".to_string(),
        message: "该歌曲在 QQ 音乐无法播放（版权或 VIP 限制），可尝试切换音源".to_string(),
        provider: "qq".to_string(),
    }
}

