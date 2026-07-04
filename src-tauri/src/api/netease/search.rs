//! 网易云搜索 + 联想。

use crate::api::{build_client, load_cookie, DEFAULT_USER_AGENT, SearchSong, SearchSuggestion};
use crate::utils::logger;
use super::{REFERER, MODULE};
// (map_netease_song 未在搜索中使用，搜索内联解析)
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
    // 改用 cloudsearch 接口（与正式搜索一致），limit 可控、条目充足，
    // 体验接近网易云官方客户端的联想面板。
    let url = "https://music.163.com/api/cloudsearch/pc";
    let cookie = load_cookie(MODULE);
    // 取前 10 条歌曲作为联想词
    const SUGGEST_LIMIT: i32 = 10;
    let params = format!("s={}&type=1&limit={}&offset=0", keyword, SUGGEST_LIMIT);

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

    // cloudsearch 返回 result.songs，每条含 name / id / ar(artists)
    if let Some(arr) = result.get("songs").and_then(|v| v.as_array()) {
        for item in arr {
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();

            // 歌手名（cloudsearch 用 ar 数组，旧接口用 artists）
            let artist = item
                .get("ar")
                .or(item.get("artists"))
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|s| s.get("name").and_then(|v| v.as_str()))
                        .collect::<Vec<_>>()
                        .join(" / ")
                })
                .unwrap_or_default();

            // 联想词：歌名 - 歌手（更贴近官方客户端展示）
            let kw = if artist.is_empty() {
                name
            } else {
                format!("{} - {}", name, artist)
            };

            let id = item
                .get("id")
                .and_then(|v| v.as_i64())
                .map(|n| n.to_string())
                .unwrap_or_default();

            if !kw.is_empty() {
                suggestions.push(SearchSuggestion {
                    keyword: kw,
                    kind: "song".to_string(),
                    platform_id: id,
                    provider: "netease".to_string(),
                });
            }
        }
    }

    Ok(suggestions)
}
