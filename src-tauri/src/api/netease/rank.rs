//! 网易云音乐排行榜：飙升榜 / 新歌榜 / 原创榜 / 热歌榜。
//! 四个榜单均通过 /api/playlist/detail 拉取（差异仅在歌单 id），
//! 后端先拉取榜单全量（有序列表），再按 page / page_size 切片返回。

use crate::api::{RankListResult, RankType, SearchSong};
use super::{map_netease_song, netease_post_json};

/// 网易云四个榜单对应的歌单 id
/// - 飙升榜 id = 19723756
/// - 新歌榜 id = 3779629
/// - 原创榜 id = 2884035
/// - 热歌榜 id = 3778678
fn playlist_id(rank_type: RankType) -> i64 {
    match rank_type {
        RankType::Surge => 19723756,
        RankType::New => 3779629,
        RankType::Origin => 2884035,
        RankType::Hot => 3778678,
    }
}

/// 当前时间戳（毫秒），用于规避缓存
fn timestamp() -> String {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis().to_string())
        .unwrap_or_else(|_| "0".to_string())
}

/// 从歌单详情拉取榜单全量歌曲（有序列表）
async fn fetch_playlist(playlist_id: i64) -> Result<Vec<SearchSong>, String> {
    let ts = timestamp();
    let json = netease_post_json(
        "https://music.163.com/api/playlist/detail",
        &format!("id={}&timestamp={}", playlist_id, ts),
    )
    .await?;

    let songs_raw = json
        .get("result")
        .and_then(|v| v.get("tracks"))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let songs: Vec<SearchSong> = songs_raw
        .iter()
        .filter_map(|s| map_netease_song(s))
        .collect();

    Ok(songs)
}

/// 返回前端约定的榜单类型字符串
fn rank_type_key(rank_type: RankType) -> &'static str {
    match rank_type {
        RankType::Surge => "surge",
        RankType::New => "new",
        RankType::Origin => "origin",
        RankType::Hot => "hot",
    }
}

/// 拉取指定榜单并按分页切片返回
pub async fn rank_list(
    rank_type: RankType,
    page: i32,
    page_size: i32,
) -> Result<RankListResult, String> {
    let all = fetch_playlist(playlist_id(rank_type)).await?;
    let total = all.len() as i32;

    // 按页切片：page 从 1 开始
    let start = ((page - 1) * page_size).max(0) as usize;
    let end = (start + page_size as usize).min(all.len());
    let songs = if start >= all.len() {
        Vec::new()
    } else {
        all[start..end].to_vec()
    };

    Ok(RankListResult {
        rank_type: rank_type_key(rank_type).to_string(),
        title: rank_type.title().to_string(),
        page,
        page_size,
        total,
        songs,
    })
}
