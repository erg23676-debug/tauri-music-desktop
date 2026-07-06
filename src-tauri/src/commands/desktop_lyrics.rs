use tauri::{Emitter, Manager};

/// 桌面歌词窗口的固定 label（单例）
pub const LABEL: &str = "desktop-lyrics";

/// 打开桌面歌词窗口（透明、无边框、置顶、不出现在任务栏）。
/// 已存在则唤起聚焦。窗口销毁时向所有窗口广播 `desktop-lyrics:closed`。
#[tauri::command]
pub async fn open_desktop_lyrics(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.show();
        let _ = window.set_focus();
        return Ok(());
    }

    let window = tauri::WebviewWindowBuilder::new(
        &app,
        LABEL,
        tauri::WebviewUrl::App("desktop-lyrics".into()),
    )
    .title("Desktop Lyrics")
    .inner_size(640.0, 150.0)
    .position(240.0, 200.0)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(true)
    .min_inner_size(360.0, 96.0)
    .build()
    .map_err(|e| format!("[desktop-lyrics] 创建窗口失败: {}", e))?;

    // 窗口被销毁时通知主窗口同步开关状态
    let app_clone = app.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            let _ = app_clone.emit("desktop-lyrics:closed", ());
        }
    });

    Ok(())
}

/// 关闭桌面歌词窗口
#[tauri::command]
pub async fn close_desktop_lyrics(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        window
            .close()
            .map_err(|e| format!("[desktop-lyrics] 关闭窗口失败: {}", e))?;
    }
    Ok(())
}

/// 设置桌面歌词是否总在最前
#[tauri::command]
pub async fn set_desktop_lyrics_always_on_top(
    app: tauri::AppHandle,
    on_top: bool,
) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        window
            .set_always_on_top(on_top)
            .map_err(|e| format!("[desktop-lyrics] 设置置顶失败: {}", e))?;
    }
    Ok(())
}

/// 设置桌面歌词鼠标穿透锁定（锁定后鼠标点击直接穿过歌词窗口）
#[tauri::command]
pub async fn set_desktop_lyrics_pin(app: tauri::AppHandle, pin: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        window
            .set_ignore_cursor_events(pin)
            .map_err(|e| format!("[desktop-lyrics] 设置穿透失败: {}", e))?;
    }
    Ok(())
}
