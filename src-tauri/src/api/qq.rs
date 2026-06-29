use crate::api::UserInfo;
use crate::utils::logger;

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
