use crate::api::{self, SearchSong, SearchSuggestion, SongUrlResult};

/// 搜索歌曲（按 provider 指定单一平台：QQ 音乐 / 网易云）
#[tauri::command]
pub async fn search_songs(
    keyword: String,
    page: Option<i32>,
    page_size: Option<i32>,
    provider: String,
) -> Result<Vec<SearchSong>, String> {
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(20);

    if keyword.is_empty() {
        return Ok(Vec::new());
    }

    api::search_songs(&keyword, page, page_size, &provider).await
}

/// 搜索联想（搜索建议）
#[tauri::command]
pub async fn search_suggestions(
    keyword: String,
    provider: String,
) -> Result<Vec<SearchSuggestion>, String> {
    if keyword.trim().is_empty() {
        return Ok(Vec::new());
    }
    api::search_suggestions(keyword.trim(), &provider).await
}

/// 获取播放链接（结构化结果，含播放限制分类）
#[tauri::command]
pub async fn get_song_url(
    provider: String,
    platform_id: String,
) -> Result<SongUrlResult, String> {
    api::get_song_url(&provider, &platform_id).await
}