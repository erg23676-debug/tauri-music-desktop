//! 网易云播放链接 + 播放限制分类。

use crate::api::{build_client, DEFAULT_USER_AGENT, PlaybackRestriction, SongUrlResult};
use crate::utils::logger;
use super::{NETEASE_QUALITY_CANDIDATES, REFERER, MODULE};

/// 网易云播放链接（按质量候选逐档探测，返回结构化结果）
pub async fn get_song_url(
    song_id: &str,
    cookie: &str,
) -> Result<SongUrlResult, String> {
    // 记录最后一次失败的限制信息
    let mut last_restriction: Option<PlaybackRestriction> = None;

    for (level, br, _label) in NETEASE_QUALITY_CANDIDATES {
        let url = "https://music.163.com/api/song/enhance/player/url";
        let params = format!("ids=[{}]&br={}&level={}", song_id, br, level);

        logger::api_request(MODULE, "POST", url, &[]);

        let client = build_client(MODULE)?;
        let mut request = client
            .post(url)
            .header("Referer", REFERER)
            .header("User-Agent", DEFAULT_USER_AGENT)
            .header("Content-Type", "application/x-www-form-urlencoded")
            .body(params);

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

        if let Some(code) = json.get("code").and_then(|v| v.as_i64()) {
            if code == 404 || code == 403 {
                last_restriction = Some(PlaybackRestriction {
                    category: "copyright_unavailable".to_string(),
                    action: "switch_source".to_string(),
                    message: "该歌曲在网易云音乐版权不可用".to_string(),
                    provider: "netease".to_string(),
                });
                continue;
            }
        }

        if let Some(item) = json
            .get("data")
            .and_then(|v| v.as_array())
            .and_then(|arr| arr.first())
        {
            let url_str = item.get("url").and_then(|v| v.as_str()).unwrap_or("");
            let br_val = item.get("br").and_then(|v| v.as_i64()).unwrap_or(0);

            if !url_str.is_empty() && br_val > 0 {
                return Ok(SongUrlResult {
                    url: url_str.to_string(),
                    success: true,
                    restriction: None,
                });
            }

            // 试听片段：freeTrialInfo
            if let Some(trial) = item.get("freeTrialInfo") {
                if trial.get("start").and_then(|v| v.as_f64()).map(|n| n >= 0.0).unwrap_or(false) {
                    last_restriction = Some(PlaybackRestriction {
                        category: "trial_only".to_string(),
                        action: "upgrade".to_string(),
                        message: "仅可试听片段，开通 VIP 即可播放完整".to_string(),
                        provider: "netease".to_string(),
                    });
                    continue;
                }
            }

            // url 为空且 br 为 0：通常是版权/付费限制，记录后继续尝试更低音质
            let fee = item.get("fee").and_then(|v| v.as_i64()).unwrap_or(0);
            let restriction = match fee {
                1 => PlaybackRestriction {
                    category: "vip_required".to_string(),
                    action: "upgrade".to_string(),
                    message: "该歌曲仅 VIP 可播放".to_string(),
                    provider: "netease".to_string(),
                },
                4 | 8 => PlaybackRestriction {
                    category: "paid_required".to_string(),
                    action: "purchase".to_string(),
                    message: "该歌曲需购买专辑".to_string(),
                    provider: "netease".to_string(),
                },
                _ => PlaybackRestriction {
                    category: "url_unavailable".to_string(),
                    action: "switch_source".to_string(),
                    message: "网易云暂无可用音源".to_string(),
                    provider: "netease".to_string(),
                },
            };
            if last_restriction.is_none() {
                last_restriction = Some(restriction);
            }
        }
    }

    Ok(SongUrlResult {
        url: String::new(),
        success: false,
        restriction: Some(classify_playback_restriction(cookie, last_restriction)),
    })
}


/// 网易云播放限制分类
/// 对应原 server.js 的 classifyNeteasePlaybackRestriction
pub fn classify_playback_restriction(
    cookie: &str,
    last_restriction: Option<PlaybackRestriction>,
) -> PlaybackRestriction {
    let logged_in = cookie.contains("MUSIC_U=");

    if !logged_in {
        return PlaybackRestriction {
            category: "login_required".to_string(),
            action: "login".to_string(),
            message: "未登录网易云音乐，请先登录".to_string(),
            provider: "netease".to_string(),
        };
    }

    last_restriction.unwrap_or(PlaybackRestriction {
        category: "url_unavailable".to_string(),
        action: "switch_source".to_string(),
        message: "该歌曲在网易云音乐无法获取播放链接".to_string(),
        provider: "netease".to_string(),
    })
}

