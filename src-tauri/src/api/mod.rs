pub mod netease;
pub mod qq;

use serde::{Deserialize, Serialize};

/// 用户信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserInfo {
    pub provider: String,
    pub logged_in: bool,
    pub user_id: String,
    pub nickname: String,
    pub avatar: String,
    pub vip_label: String,
}

/// 搜索结果歌曲
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchSong {
    pub id: String,
    pub name: String,
    pub artist: String,
    pub album: String,
    pub cover: String,
    pub duration: u64,
    pub provider: String,
    pub platform_id: String,
}

/// 聚合搜索：同时请求两个平台，合并结果
pub async fn search_songs(keyword: &str, page: i32, page_size: i32) -> Result<Vec<SearchSong>, String> {
    let (qq_result, netease_result) = tokio::join!(
        qq::search(keyword, page, page_size),
        netease::search(keyword, page, page_size)
    );

    let mut songs = Vec::new();

    match qq_result {
        Ok(mut qq_songs) => songs.append(&mut qq_songs),
        Err(e) => eprintln!("[api] QQ 搜索失败: {}", e),
    }

    match netease_result {
        Ok(mut netease_songs) => songs.append(&mut netease_songs),
        Err(e) => eprintln!("[api] 网易云搜索失败: {}", e),
    }

    Ok(songs)
}

/// 获取播放链接
/// provider: "qq" | "netease"
/// platform_id: 平台内的歌曲 ID
pub async fn get_song_url(provider: &str, platform_id: &str) -> Result<String, String> {
    // 获取 cookie
    let cookie = crate::cookie::get_cookie(provider).unwrap_or_default();

    match provider {
        "qq" => qq::get_song_url(platform_id).await,
        "netease" => netease::get_song_url(platform_id, &cookie).await,
        _ => Err(format!("[api] 不支持的音源: {}", provider)),
    }
}
