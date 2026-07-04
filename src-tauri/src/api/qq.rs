use crate::api::{build_client, load_cookie, DEFAULT_USER_AGENT, PlaybackRestriction, SearchSong, SongUrlResult, SearchSuggestion};
use crate::utils::logger;
use crate::api::RecommendSection;

/// QQ 音乐质量候选
pub const QQ_QUALITY_CANDIDATES: &[(&str, &str, &str)] = &[
    ("RS01", ".flac", "Hi-Res FLAC"),
    ("F000", ".flac", "无损 FLAC"),
    ("M800", ".mp3", "320k MP3"),
    ("M500", ".mp3", "128k MP3"),
    ("C400", ".m4a", "AAC/M4A"),
];

const REFERER: &str = "https://y.qq.com/";
const MODULE: &str = "qq";

/// QQ 音乐搜索
pub async fn search(keyword: &str, page: i32, page_size: i32) -> Result<Vec<SearchSong>, String> {
    let url = "https://u.y.qq.com/cgi-bin/musicu.fcg";
    let cookie = load_cookie(MODULE);

    let req_body = serde_json::json!({
        "music.search.SearchCgiService": {
            "method": "DoSearchForQQMusicDesktop",
            "module": "music.search.SearchCgiService",
            "param": {
                "num_per_page": page_size,
                "page_num": page,
                "query": keyword,
                "search_type": 0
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
        .get("music.search.SearchCgiService")
        .and_then(|v| v.get("data"))
        .and_then(|v| v.get("body"))
        .and_then(|v| v.get("song"))
        .and_then(|v| v.get("list"))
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
            .get("singer")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|s| s.get("name").and_then(|v| v.as_str()))
                    .collect::<Vec<_>>()
                    .join(" / ")
            })
            .unwrap_or_default();

        let album = item
            .get("album")
            .and_then(|v| v.get("name"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let album_mid = item
            .get("album")
            .and_then(|v| v.get("mid"))
            .and_then(|v| v.as_str())
            .unwrap_or("");

        let cover = if !album_mid.is_empty() {
            format!(
                "https://y.qq.com/music/photo_new/T002R300x300M000{}.jpg?max_age=2592000",
                album_mid
            )
        } else {
            String::new()
        };

        let duration = item.get("interval").and_then(|v| v.as_u64()).unwrap_or(0) * 1000;

        // 付费信息：pay.pay_play==1 表示需付费
        let pay = item.get("pay");
        let pay_play = pay
            .and_then(|v| v.get("pay_play"))
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let price_album = pay
            .and_then(|v| v.get("price_album"))
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let (fee, vip) = if pay_play == 1 {
            if price_album > 0.0 {
                (4, false)
            } else {
                (1, true)
            }
        } else {
            (0, false)
        };

        // 标称音质：优先取 file 字段中 quality 描述；线索较少，先用 size 信息粗略判断
        let quality = item
            .get("file")
            .and_then(|v| v.get("size_hires"))
            .and_then(|v| v.as_i64())
            .map(|n| if n > 0 { "Hi-Res FLAC".to_string() } else { String::new() })
            .unwrap_or_default();

        // mid 是 QQ 真正用于播放的 songmid
        let platform_id = item
            .get("mid")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| {
                // 退回到数字 id 再转字符串
                item.get("id").and_then(|v| v.as_i64()).map(|n| n.to_string()).unwrap_or_default()
            });

        songs.push(SearchSong {
            id: format!("qq_{}", id),
            name,
            artist,
            album,
            cover,
            duration,
            provider: "qq".to_string(),
            platform_id,
            fee,
            vip,
            quality,
        });
    }

    Ok(songs)
}

/// QQ 音乐搜索联想（smartbox）
pub async fn search_suggestions(keyword: &str) -> Result<Vec<SearchSuggestion>, String> {
    let url = "https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg";
    let cookie = load_cookie(MODULE);

    let params = format!(
        "key={}&format=json&inCharset=utf-8&outCharset=utf-8",
        keyword
    );
    let full_url = format!("{}?{}", url, params);

    logger::api_request(MODULE, "GET", &full_url, &[]);

    let client = build_client(MODULE)?;
    let mut request = client
        .get(&full_url)
        .header("Referer", REFERER)
        .header("User-Agent", DEFAULT_USER_AGENT);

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

    let smartbox = json
        .get("data")
        .and_then(|v| v.get("smartbox"))
        .cloned()
        .unwrap_or(serde_json::Value::Null);

    let mut suggestions = Vec::new();

    // 歌手
    if let Some(list) = smartbox
        .get("singer")
        .and_then(|v| v.get("list"))
        .and_then(|v| v.as_array())
    {
        for item in list {
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let mid = item
                .get("mid")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if !name.is_empty() {
                suggestions.push(SearchSuggestion {
                    keyword: name,
                    kind: "singer".to_string(),
                    platform_id: mid,
                    provider: "qq".to_string(),
                });
            }
        }
    }

    // 单曲
    if let Some(list) = smartbox
        .get("song")
        .and_then(|v| v.get("list"))
        .and_then(|v| v.as_array())
    {
        for item in list {
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let mid = item
                .get("mid")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if !name.is_empty() {
                suggestions.push(SearchSuggestion {
                    keyword: name,
                    kind: "song".to_string(),
                    platform_id: mid,
                    provider: "qq".to_string(),
                });
            }
        }
    }

    // 专辑
    if let Some(list) = smartbox
        .get("album")
        .and_then(|v| v.get("list"))
        .and_then(|v| v.as_array())
    {
        for item in list {
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let mid = item
                .get("mid")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if !name.is_empty() {
                suggestions.push(SearchSuggestion {
                    keyword: name,
                    kind: "album".to_string(),
                    platform_id: mid,
                    provider: "qq".to_string(),
                });
            }
        }
    }

    Ok(suggestions)
}

/// 根据 QQ Cookie 提取 uin（用于播放链接请求中的 uin 字段）
fn uin_from_cookie(cookie: &str) -> String {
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

/// 获取 QQ 音乐用户信息
pub async fn get_user_info(cookie: &str) -> Result<crate::api::UserInfo, String> {
    let uin = uin_from_cookie(cookie);

    if uin.is_empty() {
        return Ok(crate::api::UserInfo {
            provider: "qq".to_string(),
            logged_in: false,
            user_id: String::new(),
            nickname: "QQ 音乐".to_string(),
            avatar: String::new(),
            vip_label: "无VIP".to_string(),
        });
    }

    let url = format!(
        "https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg?cid=205360838&userid={uin}&reqfrom=1&g_tk=5381&loginUin={uin}&hostUin=0&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=0",
        uin = uin
    );

    logger::api_request(MODULE, "GET", &url, &[]);

    let client = reqwest::Client::new();
    let response = client
        .get(&url)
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

    if body.is_empty() {
        return Ok(crate::api::UserInfo {
            provider: "qq".to_string(),
            logged_in: true,
            user_id: uin.clone(),
            nickname: format!("QQ {}", uin),
            avatar: String::new(),
            vip_label: "无VIP".to_string(),
        });
    }

    let json: serde_json::Value = serde_json::from_str(&body)
        .map_err(|e| format!("[{}] 解析 JSON 失败: {}", MODULE, e))?;

    let data = json.get("data").cloned().unwrap_or(serde_json::Value::Null);
    let creator = data
        .get("creator")
        .or(data.get("user"))
        .or(data.get("profile"))
        .cloned()
        .unwrap_or(serde_json::Value::Null);

    let nickname = creator
        .get("nick")
        .or(creator.get("nickname"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let avatar = creator
        .get("headpic")
        .or(creator.get("avatar"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let vip_type = data
        .get("vipType")
        .or(data.get("vip_type"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);

    let vip_label = if vip_type >= 10 {
        "SVIP"
    } else if vip_type > 0 {
        "VIP"
    } else {
        "无VIP"
    }
    .to_string();
    let display_name = if !nickname.is_empty() {
        nickname
    } else {
        format!("QQ {}", uin)
    };

    Ok(crate::api::UserInfo {
        provider: "qq".to_string(),
        logged_in: true,
        user_id: uin,
        nickname: display_name,
        avatar,
        vip_label,
    })
}

/// 将 QQ 音乐歌曲 JSON 项映射为统一的 SearchSong（复用搜索解析逻辑）
fn map_qq_song(item: &serde_json::Value) -> Option<SearchSong> {
    let id = item.get("id").and_then(|v| v.as_i64()).unwrap_or(0).to_string();
    if id == "0" {
        return None;
    }
    let name = item
        .get("name")
        .or(item.get("title"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if name.is_empty() {
        return None;
    }

    let artist = item
        .get("singer")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|s| s.get("name").and_then(|v| v.as_str()))
                .collect::<Vec<_>>()
                .join(" / ")
        })
        .unwrap_or_default();

    let album_obj = item.get("album").or(item.get("albumMid"));
    let album = album_obj
        .and_then(|v| v.get("name"))
        .or_else(|| album_obj.and_then(|v| v.as_str()).map(|_| &serde_json::Value::Null))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let album_mid = album_obj
        .and_then(|v| v.get("mid"))
        .and_then(|v| v.as_str())
        .or_else(|| album_obj.and_then(|v| v.as_str()))
        .unwrap_or("");
    let cover = if !album_mid.is_empty() {
        format!(
            "https://y.qq.com/music/photo_new/T002R300x300M000{}.jpg?max_age=2592000",
            album_mid
        )
    } else {
        String::new()
    };

    let duration = item.get("interval").and_then(|v| v.as_u64()).unwrap_or(0) * 1000;
    let pay = item.get("pay");
    let pay_play = pay
        .and_then(|v| v.get("pay_play"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let price_album = pay
        .and_then(|v| v.get("price_album"))
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    let (fee, vip) = if pay_play == 1 {
        if price_album > 0.0 {
            (4, false)
        } else {
            (1, true)
        }
    } else {
        (0, false)
    };
    let quality = item
        .get("file")
        .and_then(|v| v.get("size_hires"))
        .and_then(|v| v.as_i64())
        .map(|n| if n > 0 { "Hi-Res FLAC".to_string() } else { String::new() })
        .unwrap_or_default();
    let platform_id = item
        .get("mid")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            item.get("id").and_then(|v| v.as_i64()).map(|n| n.to_string()).unwrap_or_default()
        });

    Some(SearchSong {
        id: format!("qq_{}", id),
        name,
        artist,
        album,
        cover,
        duration,
        provider: "qq".to_string(),
        platform_id,
        fee,
        vip,
        quality,
    })
}

/// 通用 POST 请求 QQ musicu.fcg，返回解析后的 JSON
async fn qq_musicu_post(req_body: &serde_json::Value) -> Result<serde_json::Value, String> {
    let url = "https://u.y.qq.com/cgi-bin/musicu.fcg";
    let cookie = load_cookie(MODULE);
    let client = build_client(MODULE)?;
    let mut request = client
        .post(url)
        .header("Referer", REFERER)
        .header("User-Agent", DEFAULT_USER_AGENT)
        .header("Content-Type", "application/json")
        .json(req_body);
    if !cookie.is_empty() {
        request = request.header("Cookie", &cookie);
    }
    let response = request
        .send()
        .await
        .map_err(|e| format!("[{}] 推荐请求失败: {}", MODULE, e))?;
    let status = response.status().as_u16();
    let body = response
        .text()
        .await
        .map_err(|e| format!("[{}] 读取推荐响应失败: {}", MODULE, e))?;
    logger::api_response(MODULE, status, &body);
    serde_json::from_str(&body)
        .map_err(|e| format!("[{}] 解析推荐 JSON 失败: {}", MODULE, e))
}

/// QQ 音乐推荐首页：最新音乐 + 热歌榜 + 飙升榜
pub async fn recommend_home() -> Result<Vec<RecommendSection>, String> {
    let mut sections = Vec::new();

    // 一次请求拉取多个榜单（新歌榜 idx=27, 热歌榜 idx=4, 飙升榜 idx=62）
    let req_body = serde_json::json!({
        "comm": { "ct": "24", "cv": "0" },
        "req_1": {
            "module": "musicToplist.ToplistInfoServer",
            "method": "GetDetail",
            "param": { "topId": 27, "offset": 0, "num": 12, "period": "2023-01-01" }
        },
        "req_2": {
            "module": "musicToplist.ToplistInfoServer",
            "method": "GetDetail",
            "param": { "topId": 4, "offset": 0, "num": 12, "period": "2023-01-01" }
        }
    });

    let json = qq_musicu_post(&req_body).await.unwrap_or_default();

    // 新歌榜（topId=27）
    if let Some(data) = json.get("req_1").and_then(|v| v.get("data")) {
        let songs_raw = data
            .get("data")
            .and_then(|v| v.get("songInfoList"))
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        let songs: Vec<SearchSong> = songs_raw
            .iter()
            .filter_map(|item| {
                let inner = item.get("song").or(item.get("trackInfo")).unwrap_or(item);
                map_qq_song(inner)
            })
            .take(12)
            .collect();
        if !songs.is_empty() {
            sections.push(RecommendSection {
                kind: "new_songs".to_string(),
                title: "新歌榜".to_string(),
                subtitle: "QQ 音乐新歌".to_string(),
                songs,
            });
        }
    }

    // 热歌榜（topId=4）
    if let Some(data) = json.get("req_2").and_then(|v| v.get("data")) {
        let songs_raw = data
            .get("data")
            .and_then(|v| v.get("songInfoList"))
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        let songs: Vec<SearchSong> = songs_raw
            .iter()
            .filter_map(|item| {
                let inner = item.get("song").or(item.get("trackInfo")).unwrap_or(item);
                map_qq_song(inner)
            })
            .take(12)
            .collect();
        if !songs.is_empty() {
            sections.push(RecommendSection {
                kind: "hot_songs".to_string(),
                title: "热歌榜".to_string(),
                subtitle: "QQ 音乐热歌".to_string(),
                songs,
            });
        }
    }

    Ok(sections)
}
