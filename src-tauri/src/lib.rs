mod api;
mod commands;
mod cookie;
mod utils;

/// 测试命令
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            commands::auth::save_cookie,
            commands::auth::get_cookie,
            commands::auth::open_login,
            commands::auth::close_login_window,
            commands::user::get_user_info,
            commands::user::get_all_user_infos,
            commands::user::logout
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
