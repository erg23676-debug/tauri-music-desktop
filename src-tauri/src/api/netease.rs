use crate::api::{UserInfo, SearchSong};
use crate::utils::logger;

/// 网易云音乐搜索
pub async fn search(keyword: &str, page: i32, page_size: i32) -> Result<Vec<SearchSong>, String> {
    let module = "netease";
    let url = "https://music.163.com/api/cloudsearch/pc";

    let offset = (page - 1) * page_size;

    let params = format!("s={}&type=1&limit={}&offset={}", keyword, page_size, offset);

    logger::api_request(module, "POST", url, &[]);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("[{}] 创建客户端失败: {}", module, e))?;

    let response = client
        .post(url)
        .header("Referer", "https://music.163.com/")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(params)
        .send()
        .await
        .map_err(|e| format!("[{}] 请求失败: {}", module, e))?;

    let status = response.status().as_u16();
    let body = response.text().await.map_err(|e| format!("[{}] 读取响应失败: {}", module, e))?;

    logger::api_response(module, status, &body);

    let json: serde_json::Value = serde_json::from_str(&body).map_err(|e| format!("[{}] 解析 JSON 失败: {}", module, e))?;

    let data = json
        .get("result")
        .and_then(|v| v.get("songs"))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut songs = Vec::new();

    for item in data {
        let id = item.get("id").and_then(|v| v.as_i64()).unwrap_or(0).to_string();
        let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();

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

        // 网易云封面 URL 处理
        let cover = if cover_raw.is_empty() {
            String::new()
        } else if cover_raw.starts_with("http") {
            cover_raw
        } else {
            format!("https://p1.music.126.net{}", cover_raw)
        };

        let duration = item.get("dt").or(item.get("duration")).and_then(|v| v.as_u64()).unwrap_or(0);

        songs.push(SearchSong {
            id: format!("netease_{}", id),
            name,
            artist,
            album,
            cover,
            duration,
            provider: "netease".to_string(),
            platform_id: id,
        });
    }

    Ok(songs)
}

/// 获取网易云音乐播放链接
pub async fn get_song_url(song_id: &str, cookie: &str) -> Result<String, String> {
    let module = "netease";
    let url = "https://music.163.com/api/song/enhance/player/url";

    let params = format!("ids=[{}]&br=999000", song_id);

    logger::api_request(module, "POST", url, &[]);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("[{}] 创建客户端失败: {}", module, e))?;

    let mut request = client
        .post(url)
        .header("Referer", "https://music.163.com/")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(params);

    // 如果有 Cookie，添加到请求中
    if !cookie.is_empty() {
        request = request.header("Cookie", cookie);
    }

    let response = request
        .send()
        .await
        .map_err(|e| format!("[{}] 请求失败: {}", module, e))?;

    let status = response.status().as_u16();
    let body = response.text().await.map_err(|e| format!("[{}] 读取响应失败: {}", module, e))?;

    logger::api_response(module, status, &body);

    let json: serde_json::Value = serde_json::from_str(&body)
        .map_err(|e| format!("[{}] 解析 JSON 失败: {}", module, e))?;

    let data = json
        .get("data")
        .and_then(|v| v.as_array())
        .and_then(|arr| arr.first())
        .cloned()
        .unwrap_or(serde_json::Value::Null);

    let url = data.get("url").and_then(|v| v.as_str()).unwrap_or("");

    if url.is_empty() {
        return Err("[netease] 无法获取播放链接，可能需要 VIP 或版权限制".to_string());
    }

    Ok(url.to_string())
}

/// 获取网易云音乐用户信息
pub async fn get_user_info(cookie: &str) -> Result<UserInfo, String> {
    let module = "netease";
    let url = "https://music.163.com/api/nuser/account/get";

    logger::api_request(module, "GET", url, &[]);

    let client = reqwest::Client::new();
    let response = client
        .get(url)
        .header("Cookie", cookie)
        .header("Referer", "https://music.163.com/")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .send()
        .await
        .map_err(|e| format!("[{}] 请求失败: {}", module, e))?;

    let status = response.status().as_u16();
    let body = response.text().await.map_err(|e| format!("[{}] 读取响应失败: {}", module, e))?;

    logger::api_response(module, status, &body);

    let json: serde_json::Value = serde_json::from_str(&body).map_err(|e| format!("[{}] 解析 JSON 失败: {}", module, e))?;

    let profile = json.get("profile").cloned().unwrap_or(serde_json::Value::Null);
    let account = json.get("account").cloned().unwrap_or(serde_json::Value::Null);

    let user_id = profile.get("userId").or(account.get("userId")).and_then(|v| v.as_i64()).map(|v| v.to_string()).unwrap_or_default();
    let nickname = profile.get("nickname").and_then(|v| v.as_str()).unwrap_or("网易云用户").to_string();
    let avatar = profile.get("avatarUrl").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let vip_type = account.get("vipType").and_then(|v| v.as_i64()).unwrap_or(0);

    let vip_label = if vip_type >= 10 { "SVIP" } else if vip_type > 0 { "VIP" } else { "无VIP" }.to_string();

    Ok(UserInfo {
        provider: "netease".to_string(),
        logged_in: !user_id.is_empty(),
        user_id,
        nickname,
        avatar,
        vip_label,
    })
}
