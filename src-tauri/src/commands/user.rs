use crate::api::{self, UserInfo};
use crate::cookie;
use std::collections::HashMap;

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
        "netease" => api::netease::user::get_user_info(&cookie).await,
        "qq" => api::qq::user::get_user_info(&cookie).await,
        _ => Err("[api] 未知的音源类型".to_string()),
    }
}

/// 退出登录（清除指定平台的 Cookie）
#[tauri::command]
pub async fn logout(provider: String) -> Result<(), String> {
    cookie::delete_cookie(&provider)
}

/// 批量获取所有已登录平台的用户信息
#[tauri::command]
pub async fn get_all_user_infos() -> Result<HashMap<String, UserInfo>, String> {
    let providers = vec!["netease", "qq"];
    let mut result = HashMap::new();

    for provider in providers {
        let cookie = cookie::get_cookie(provider)?;
        if cookie.is_empty() {
            // 未登录的平台直接跳过，不调用接口
            continue;
        }

        let info = match provider {
            "netease" => api::netease::user::get_user_info(&cookie).await,
            "qq" => api::qq::user::get_user_info(&cookie).await,
            _ => continue,
        };

        match info {
            Ok(user_info) => {
                result.insert(provider.to_string(), user_info);
            }
            Err(e) => {
                eprintln!("[user] 获取 {} 用户信息失败: {}", provider, e);
                // 获取失败时返回未登录状态
                result.insert(
                    provider.to_string(),
                    UserInfo {
                        provider: provider.to_string(),
                        logged_in: false,
                        user_id: String::new(),
                        nickname: String::new(),
                        avatar: String::new(),
                        vip_label: "无VIP".to_string(),
                    },
                );
            }
        }
    }

    Ok(result)
}
