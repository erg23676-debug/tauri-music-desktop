use tauri::webview::Cookie;
use tauri::{Emitter, Manager};

use crate::cookie;

/// 保存 Cookie
#[tauri::command]
pub fn save_cookie(provider: String, cookie_text: String) -> Result<(), String> {
    cookie::save_cookie(&provider, &cookie_text)
}

/// 获取 Cookie
#[tauri::command]
pub fn get_cookie(provider: String) -> Result<String, String> {
    cookie::get_cookie(&provider)
}

/// 打开登录窗口
#[tauri::command]
pub async fn open_login(provider: String, app: tauri::AppHandle) -> Result<(), String> {
    let (url, title) = match provider.as_str() {
        "netease" => ("https://music.163.com/", "网易云音乐登录"),
        "qq" => ("https://y.qq.com/", "QQ 音乐登录"),
        _ => return Err("[login] 未知的音源类型".to_string()),
    };

    let label = format!("login-{}", provider);

    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.set_focus();
        return Ok(());
    }

    let webview_url = tauri::WebviewUrl::External(url.parse().unwrap());
    let window = tauri::WebviewWindowBuilder::new(&app, &label, webview_url)
        .title(title)
        .inner_size(900.0, 700.0)
        .center()
        .build()
        .map_err(|e| format!("[login] 创建窗口失败: {}", e))?;

    // 窗口关闭时通知前端（用户手动关闭未登录）
    let app_clone_for_close = app.clone();
    let provider_clone_for_close = provider.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            let _ = app_clone_for_close.emit("login:closed", &provider_clone_for_close);
        }
    });

    let provider_clone = provider.clone();
    let app_clone = app.clone();
    let label_clone = label.clone();

    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(3)).await;

        let max_attempts = 150;
        for _ in 0..max_attempts {
            let window = match app_clone.get_webview_window(&label_clone) {
                Some(w) => w,
                None => return,
            };

            match window.cookies() {
                Ok(cookies) => {
                    let is_logged_in = match provider_clone.as_str() {
                        "netease" => netease_has_login(&cookies),
                        "qq" => qq_has_login(&cookies),
                        _ => false,
                    };

                    if is_logged_in {
                        let cookie_str = cookies_to_string(&cookies);
                        let _ = cookie::save_cookie(&provider_clone, &cookie_str);
                        let _ = app_clone.emit("login:completed", &provider_clone);
                        let _ = window.close();
                        return;
                    }
                }
                Err(_) => {}
            }

            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        }
    });

    Ok(())
}

/// 关闭登录窗口
#[tauri::command]
pub async fn close_login_window(provider: String, app: tauri::AppHandle) -> Result<(), String> {
    let label = format!("login-{}", provider);
    if let Some(window) = app.get_webview_window(&label) {
        window.close().map_err(|e| format!("[login] 关闭窗口失败: {}", e))?;
    }
    Ok(())
}

/// 将 Cookie 列表转换为字符串
fn cookies_to_string(cookies: &[Cookie<'static>]) -> String {
    cookies
        .iter()
        .map(|c| format!("{}={}", c.name(), c.value()))
        .collect::<Vec<_>>()
        .join("; ")
}

/// 检测网易云音乐是否已登录
fn netease_has_login(cookies: &[Cookie<'static>]) -> bool {
    cookies.iter().any(|c| c.name() == "MUSIC_U")
}

/// 检测 QQ 音乐是否已登录
fn qq_has_login(cookies: &[Cookie<'static>]) -> bool {
    let has_uin = cookies.iter().any(|c| c.name() == "uin");
    let has_key = cookies.iter().any(|c| {
        c.name() == "qm_keyst"
            || c.name() == "qqmusic_key"
            || c.name() == "music_key"
    });
    has_uin && has_key
}
