mod api;
mod commands;
mod cookie;
mod proxy;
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
        .plugin(tauri_plugin_http::init())
        .setup(|_app| {
            tauri::async_runtime::spawn(proxy::start_server());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            commands::auth::save_cookie,
            commands::auth::get_cookie,
            commands::auth::open_login,
            commands::auth::close_login_window,
            commands::user::get_user_info,
            commands::user::get_all_user_infos,
            commands::user::logout,
            commands::search::search_songs,
            commands::search::search_suggestions,
            commands::search::get_song_url,
            commands::lyrics::get_lyrics,
            commands::desktop_lyrics::open_desktop_lyrics,
            commands::desktop_lyrics::close_desktop_lyrics,
            commands::desktop_lyrics::set_desktop_lyrics_always_on_top,
            commands::desktop_lyrics::set_desktop_lyrics_pin,
            commands::recommend::recommend_section,
            commands::rank::rank_list,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
