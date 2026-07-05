//! QQ 音乐 API 适配器。
//! 按功能拆分为子模块：search / song / user / recommend。
//! 本文件放共享常量、工具函数与模块声明。

pub mod rank;
pub mod recommend;
pub mod search;
pub mod song;
pub mod user;

use crate::api::SearchSong;

/// QQ 音乐质量候选
pub const QQ_QUALITY_CANDIDATES: &[(&str, &str, &str)] = &[
    ("RS01", ".flac", "Hi-Res FLAC"),
    ("F000", ".flac", "无损 FLAC"),
    ("M800", ".mp3", "320k MP3"),
    ("M500", ".mp3", "128k MP3"),
    ("C400", ".m4a", "AAC/M4A"),
];

pub const REFERER: &str = "https://y.qq.com/";
pub const MODULE: &str = "qq";

/// 将 QQ 音乐歌曲 JSON 项映射为统一的 SearchSong
pub fn map_qq_song(item: &serde_json::Value) -> Option<SearchSong> {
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
pub async fn qq_musicu_post(req_body: &serde_json::Value) -> Result<serde_json::Value, String> {
    use crate::api::{build_client, load_cookie, DEFAULT_USER_AGENT};
    use crate::utils::logger;
    let url = "https://u.y.qq.com/cgi-bin/musicu.fcg";
    let cookie = load_cookie(MODULE);
    let client = build_client(MODULE)?;
    // 记录请求日志
    logger::api_request(MODULE, "POST", url, &[("body", &req_body.to_string())]);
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
