use crate::api::{self, UserInfo};
use crate::cookie;

/// 获取用户信息
#[tauri::command]
pub async fn get_user_info(provider: String) -> Result<UserInfo, String> {
    let cookie = cookie::get_cookie(&provider)?;
    if cookie.is_empty() {
        return Ok(UserInfo {
            provider,
            logged_in: false,
            user_id: String::new(),
            nickname: String::new(),
            avatar: String::new(),
            vip_label: "无VIP".to_string(),
        });
    }

    match provider.as_str() {
        "netease" => api::netease::get_user_info(&cookie).await,
        "qq" => api::qq::get_user_info(&cookie).await,
        _ => Err("[api] 未知的音源类型".to_string()),
    }
}
