//! QQ 音乐用户信息。
use crate::api::DEFAULT_USER_AGENT;
use crate::utils::logger;
use super::{REFERER, MODULE};


/// 获取 QQ 音乐用户信息
pub async fn get_user_info(cookie: &str) -> Result<crate::api::UserInfo, String> {
    let uin = super::song::uin_from_cookie(cookie);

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

