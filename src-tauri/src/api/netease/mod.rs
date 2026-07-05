//! 网易云音乐 API 适配器。
//! 按功能拆分为子模块：search / song / user / recommend。
//! 本文件放共享常量、工具函数与模块声明。

pub mod rank;
pub mod recommend;
pub mod search;
pub mod song;
pub mod user;

use crate::api::SearchSong;

/// 网易云音乐质量候选（名称, 比特率, 中文描述）
pub const NETEASE_QUALITY_CANDIDATES: &[(&str, u32, &str)] = &[
    ("jymaster", 1999000, "超清母带"),
    ("hires", 1999000, "高清臻音"),
    ("lossless", 1411000, "无损"),
    ("exhigh", 999000, "极高"),
    ("standard", 128000, "标准"),
];

pub const REFERER: &str = "https://music.163.com/";
pub const MODULE: &str = "netease";

/// 将网易云歌曲 JSON 项映射为统一的 SearchSong
pub fn map_netease_song(item: &serde_json::Value) -> Option<SearchSong> {
    let id = item.get("id").and_then(|v| v.as_i64()).unwrap_or(0).to_string();
    if id == "0" {
        return None;
    }
    let name = item
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if name.is_empty() {
        return None;
    }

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
    let fee = item
        .get("fee")
        .and_then(|v| v.as_u64())
        .map(|n| n as u32)
        .unwrap_or(0);
    let vip = fee == 1;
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

    Some(SearchSong {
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
    })
}

/// 通用 POST 请求网易云接口，返回解析后的 JSON
pub async fn netease_post_json(url: &str, params: &str) -> Result<serde_json::Value, String> {
    use crate::api::{build_client, load_cookie, DEFAULT_USER_AGENT};
    use crate::utils::logger;
    let cookie = load_cookie(MODULE);
    let client = build_client(MODULE)?;
    // 记录请求日志
    logger::api_request(MODULE, "POST", url, &[("params", params)]);
    let mut request = client
        .post(url)
        .header("Referer", REFERER)
        .header("User-Agent", DEFAULT_USER_AGENT)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(params.to_string());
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
