//! 网易云用户信息。
use crate::api::DEFAULT_USER_AGENT;
use crate::utils::logger;
use super::{REFERER, MODULE};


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

