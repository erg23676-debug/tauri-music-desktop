use crate::api::{build_client, load_cookie, DEFAULT_USER_AGENT, PlaybackRestriction, SearchSong, SongUrlResult, SearchSuggestion};
use crate::utils::logger;

/// 网易云音乐质量候选（名称, 比特率, 中文描述）
pub const NETEASE_QUALITY_CANDIDATES: &[(&str, u32, &str)] = &[
    ("jymaster", 1999000, "超清母带"),
    ("hires", 1999000, "高清臻音"),
    ("lossless", 1411000, "无损"),
    ("exhigh", 999000, "极高"),
    ("standard", 128000, "标准"),
];

const REFERER: &str = "https://music.163.com/";
const MODULE: &str = "netease";

/// 网易云搜索
pub async fn search(keyword: &str, page: i32, page_size: i32) -> Result<Vec<SearchSong>, String> {
    let url = "https://music.163.com/api/cloudsearch/pc";
    let cookie = load_cookie(MODULE);

    let offset = (page - 1) * page_size;
    let params = format!("s={}&type=1&limit={}&offset={}", keyword, page_size, offset);

    logger::api_request(MODULE, "POST", url, &[]);

    let client = build_client(MODULE)?;
    let mut request = client
        .post(url)
        .header("Referer", REFERER)
        .header("User-Agent", DEFAULT_USER_AGENT)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(params);

    if !cookie.is_empty() {
        request = request.header("Cookie", &cookie);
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

    let data = json
        .get("result")
        .and_then(|v| v.get("songs"))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut songs = Vec::new();

    for item in data {
        let id = item.get("id").and_then(|v| v.as_i64()).unwrap_or(0).to_string();
        let name = item
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let artist = item
            .get("ar")
            .or(item.get("artists"))
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|s| s.get("name").and_then(|v| v.as_str()))
                    .collect::<Vec<_>>()
                    .join(" / ")
            })
            .unwrap_or_default();

        let album_obj = item.get("al").or(item.get("album"));

        let album = album_obj
            .and_then(|v| v.get("name"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let cover_raw = album_obj
            .and_then(|v| v.get("picUrl"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let cover = if cover_raw.is_empty() {
            String::new()
        } else if cover_raw.starts_with("http") {
            cover_raw
        } else {
            format!("https://p1.music.126.net{}", cover_raw)
        };

        let duration = item
            .get("dt")
            .or(item.get("duration"))
            .and_then(|v| v.as_u64())
            .unwrap_or(0);

        // 网易云 fee 字段：0=免费, 1=VIP, 4=购买专辑, 8=低音质免费
        let fee = item
            .get("fee")
            .and_then(|v| v.as_u64())
            .map(|n| n as u32)
            .unwrap_or(0);
        let vip = fee == 1;

        // 标称音质：根据 h/bt/m/rt 等字段推断
        let quality = if item
            .get("hr")
            .and_then(|v| v.as_i64())
            .map(|n| n > 0)
            .unwrap_or(false)
        {
            "Hi-Res".to_string()
        } else if item
            .get("sq")
            .and_then(|v| v.as_i64())
            .map(|n| n > 0)
            .unwrap_or(false)
        {
            "无损 FLAC".to_string()
        } else {
            String::new()
        };

        songs.push(SearchSong {
            id: format!("netease_{}", id),
            name,
            artist,
            album,
            cover,
            duration,
            provider: "netease".to_string(),
            platform_id: id,
            fee,
            vip,
            quality,
        });
    }

    Ok(songs)
}

/// 网易云搜索联想（搜索建议）
pub async fn search_suggestions(keyword: &str) -> Result<Vec<SearchSuggestion>, String> {
    let url = "https://music.163.com/api/search/suggest/web";
    let cookie = load_cookie(MODULE);
    let params = format!("s={}", keyword);

    logger::api_request(MODULE, "POST", url, &[]);

    let client = build_client(MODULE)?;
    let mut request = client
        .post(url)
        .header("Referer", REFERER)
        .header("User-Agent", DEFAULT_USER_AGENT)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(params);

    if !cookie.is_empty() {
        request = request.header("Cookie", &cookie);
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

    let result = json
        .get("result")
        .cloned()
        .unwrap_or(serde_json::Value::Null);

    let mut suggestions = Vec::new();

    // allsongs / songs / artists / albums / playlists 多种结构兜底
    if let Some(arr) = result.get("allMatch").and_then(|v| v.as_array()) {
        for item in arr {
            let kw = item
                .get("keyword")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let kind = item
                .get("type")
                .and_then(|v| v.as_i64())
                .map(|n| match n {
                    1 => "song",
                    100 => "singer",
                    10 => "album",
                    1000 => "playlist",
                    _ => "default",
                })
                .unwrap_or("default")
                .to_string();
            if !kw.is_empty() {
                suggestions.push(SearchSuggestion {
                    keyword: kw,
                    kind,
                    platform_id: String::new(),
                    provider: "netease".to_string(),
                });
            }
        }
    }

    // 兼容旧结构 result.songs
    if suggestions.is_empty() {
        if let Some(arr) = result.get("songs").and_then(|v| v.as_array()) {
            for item in arr {
                let name = item
                    .get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let id = item
                    .get("id")
                    .and_then(|v| v.as_i64())
                    .map(|n| n.to_string())
                    .unwrap_or_default();
                if !name.is_empty() {
                    suggestions.push(SearchSuggestion {
                        keyword: name,
                        kind: "song".to_string(),
                        platform_id: id,
                        provider: "netease".to_string(),
                    });
                }
            }
        }
    }

    Ok(suggestions)
}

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

/// 获取网易云用户信息
pub async fn get_user_info(cookie: &str) -> Result<crate::api::UserInfo, String> {
    let url = "https://music.163.com/api/nuser/account/get";

    logger::api_request(MODULE, "GET", url, &[]);

    let client = reqwest::Client::new();
    let response = client
        .get(url)
        .header("Cookie", cookie)
        .header("Referer", REFERER)
        .header("User-Agent", DEFAULT_USER_AGENT)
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

    let profile = json.get("profile").cloned().unwrap_or(serde_json::Value::Null);
    let account = json.get("account").cloned().unwrap_or(serde_json::Value::Null);

    let user_id = profile
        .get("userId")
        .or(account.get("userId"))
        .and_then(|v| v.as_i64())
        .map(|v| v.to_string())
        .unwrap_or_default();
    let nickname = profile
        .get("nickname")
        .and_then(|v| v.as_str())
        .unwrap_or("网易云用户")
        .to_string();
    let avatar = profile
        .get("avatarUrl")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let vip_type = account.get("vipType").and_then(|v| v.as_i64()).unwrap_or(0);

    let vip_label = if vip_type >= 10 {
        "SVIP"
    } else if vip_type > 0 {
        "VIP"
    } else {
        "无VIP"
    }
    .to_string();

    Ok(crate::api::UserInfo {
        provider: "netease".to_string(),
        logged_in: !user_id.is_empty(),
        user_id,
        nickname,
        avatar,
        vip_label,
    })
}