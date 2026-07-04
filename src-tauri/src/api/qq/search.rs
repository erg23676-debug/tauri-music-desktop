//! QQ 音乐搜索 + 联想。

use crate::api::{build_client, load_cookie, DEFAULT_USER_AGENT, SearchSong, SearchSuggestion};
use crate::utils::logger;
use super::{REFERER, MODULE};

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

