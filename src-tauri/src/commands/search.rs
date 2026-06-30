use crate::api::{self, SearchSong};

/// 搜索歌曲（聚合 QQ 音乐和网易云音乐）
#[tauri::command]
pub async fn search_songs(
    keyword: String,
    page: Option<i32>,
    page_size: Option<i32>,
) -> Result<Vec<SearchSong>, String> {
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(20);

    if keyword.is_empty() {
        return Ok(Vec::new());
    }

    api::search_songs(&keyword, page, page_size).await
}

/// 获取播放链接
#[tauri::command]
pub async fn get_song_url(provider: String, platform_id: String) -> Result<String, String> {
    api::get_song_url(&provider, &platform_id).await
}
