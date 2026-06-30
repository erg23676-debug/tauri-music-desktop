use crate::api::{UserInfo, SearchSong};
use crate::utils::logger;

/// QQ 音乐质量候选
const QQ_QUALITY_CANDIDATES: &[(&str, &str, &str)] = &[
    ("RS01", ".flac", "Hi-Res FLAC"),
    ("F000", ".flac", "无损 FLAC"),
    ("M800", ".mp3", "320k MP3"),
    ("M500", ".mp3", "128k MP3"),
    ("C400", ".m4a", "AAC/M4A"),
];

/// QQ 音乐搜索
pub async fn search(keyword: &str, page: i32, page_size: i32) -> Result<Vec<SearchSong>, String> {
    let module = "qq";
    let url = "https://u.y.qq.com/cgi-bin/musicu.fcg";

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

    logger::api_request(module, "POST", url, &[]);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("[{}] 创建客户端失败: {}", module, e))?;

    let response = client
        .post(url)
        .header("Referer", "https://y.qq.com/")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .header("Content-Type", "application/json")
        .json(&req_body)
        .send()
        .await
        .map_err(|e| format!("[{}] 请求失败: {}", module, e))?;

    let status = response.status().as_u16();
    let body = response.text().await.map_err(|e| format!("[{}] 读取响应失败: {}", module, e))?;

    logger::api_response(module, status, &body);

    let json: serde_json::Value = serde_json::from_str(&body).map_err(|e| format!("[{}] 解析 JSON 失败: {}", module, e))?;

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
        let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
        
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
            format!("https://y.qq.com/music/photo_new/T002R300x300M000{}.jpg?max_age=2592000", album_mid)
        } else {
            String::new()
        };

        let duration = item.get("interval").and_then(|v| v.as_u64()).unwrap_or(0) * 1000;

        songs.push(SearchSong {
            id: format!("qq_{}", id),
            name,
            artist,
            album,
            cover,
            duration,
            provider: "qq".to_string(),
            platform_id: id,
        });
    }

    Ok(songs)
}

/// 获取 QQ 音乐播放链接
pub async fn get_song_url(song_mid: &str) -> Result<String, String> {
    let module = "qq";
    let url = "https://u.y.qq.com/cgi-bin/musicu.fcg";

    for (prefix, _ext, _quality) in QQ_QUALITY_CANDIDATES {
        let req_body = serde_json::json!({
            "req_0": {
                "module": "vkey.GetVkeyServer",
                "method": "CgiGetVkey",
                "param": {
                    "guid": "10000",
                    "songmid": [song_mid],
                    "songtype": [0],
                    "uin": "0",
                    "loginflag": 1,
                    "platform": "20",
                    "filename": [format!("{}{}{}", prefix, song_mid, _ext)]
                }
            }
        });

        logger::api_request(module, "POST", url, &[]);

        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .map_err(|e| format!("[{}] 创建客户端失败: {}", module, e))?;

        let response = client
            .post(url)
            .header("Referer", "https://y.qq.com/")
            .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
            .header("Content-Type", "application/json")
            .json(&req_body)
            .send()
            .await
            .map_err(|e| format!("[{}] 请求失败: {}", module, e))?;

        let status = response.status().as_u16();
        let body = response.text().await.map_err(|e| format!("[{}] 读取响应失败: {}", module, e))?;

        logger::api_response(module, status, &body);

        let json: serde_json::Value = serde_json::from_str(&body)
            .map_err(|e| format!("[{}] 解析 JSON 失败: {}", module, e))?;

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

            return Ok(format!("{}{}", sip, purl));
        }
    }

    Err("[qq] 无法获取播放链接，可能需要 VIP 或版权限制".to_string())
}

/// 获取 QQ 音乐用户信息
pub async fn get_user_info(cookie: &str) -> Result<UserInfo, String> {
    let module = "qq";
    let uin = extract_qq_uin(cookie);

    if uin.is_empty() {
        return Ok(UserInfo {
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

    logger::api_request(module, "GET", &url, &[]);

    let client = reqwest::Client::new();
    let response = client
        .get(&url)
        .header("Cookie", cookie)
        .header("Referer", "https://y.qq.com/")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .send()
        .await
        .map_err(|e| format!("[{}] 请求失败: {}", module, e))?;

    let status = response.status().as_u16();
    let body = response.text().await.map_err(|e| format!("[{}] 读取响应失败: {}", module, e))?;

    logger::api_response(module, status, &body);

    if body.is_empty() {
        return Ok(UserInfo {
            provider: "qq".to_string(),
            logged_in: true,
            user_id: uin.clone(),
            nickname: format!("QQ {}", uin),
            avatar: String::new(),
            vip_label: "无VIP".to_string(),
        });
    }

    let json: serde_json::Value = serde_json::from_str(&body).map_err(|e| format!("[{}] 解析 JSON 失败: {}", module, e))?;

    let data = json.get("data").cloned().unwrap_or(serde_json::Value::Null);
    let creator = data.get("creator").or(data.get("user")).or(data.get("profile")).cloned().unwrap_or(serde_json::Value::Null);

    let nickname = creator.get("nick").or(creator.get("nickname")).and_then(|v| v.as_str()).unwrap_or("").to_string();
    let avatar = creator.get("headpic").or(creator.get("avatar")).and_then(|v| v.as_str()).unwrap_or("").to_string();
    let vip_type = data.get("vipType").or(data.get("vip_type")).and_then(|v| v.as_i64()).unwrap_or(0);

    let vip_label = if vip_type >= 10 { "SVIP" } else if vip_type > 0 { "VIP" } else { "无VIP" }.to_string();
    let display_name = if !nickname.is_empty() { nickname } else { format!("QQ {}", uin) };

    Ok(UserInfo {
        provider: "qq".to_string(),
        logged_in: true,
        user_id: uin,
        nickname: display_name,
        avatar,
        vip_label,
    })
}

/// 从 QQ Cookie 中提取 uin
fn extract_qq_uin(cookie: &str) -> String {
    for part in cookie.split(';') {
        let part = part.trim();
        if let Some((key, value)) = part.split_once('=') {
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
