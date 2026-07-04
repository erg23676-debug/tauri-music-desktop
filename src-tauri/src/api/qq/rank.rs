//! QQ 音乐排行榜：飙升榜 / 新歌榜 / 原创榜 / 热歌榜。
//! 四个榜单统一通过 musicu ToplistInfoServer 拉取（差异仅在 topId），
//! 后端先拉取榜单全量（有序列表），再按 page / page_size 切片返回。

use crate::api::{RankListResult, RankType, SearchSong};
use super::{map_qq_song, qq_musicu_post};

/// QQ 音乐四个榜单对应的 topId
/// - 飙升榜 topId = 3
/// - 新歌榜 topId = 27
/// - 原创榜 topId = 62
/// - 热歌榜 topId = 4
fn top_id(rank_type: RankType) -> i32 {
    match rank_type {
        RankType::Surge => 3,
        RankType::New => 27,
        RankType::Origin => 62,
        RankType::Hot => 4,
    }
}

/// 从 musicu ToplistInfoServer 拉取单个榜单的全量歌曲（有序列表）
async fn fetch_toplist(top_id: i32) -> Result<Vec<SearchSong>, String> {
    let req_body = serde_json::json!({
        "comm": { "ct": "24", "cv": "0" },
        "req": {
            "module": "musicToplist.ToplistInfoServer",
            "method": "GetDetail",
            "param": { "topId": top_id, "offset": 0, "num": 100, "period": "2023-01-01" }
        }
    });

    let json = qq_musicu_post(&req_body).await.unwrap_or_default();
    let songs_raw = json
        .get("req")
        .and_then(|v| v.get("data"))
        .and_then(|v| v.get("data"))
        .and_then(|v| v.get("songInfoList"))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let songs: Vec<SearchSong> = songs_raw
        .iter()
        .filter_map(|item| {
            let inner = item.get("song").or(item.get("trackInfo")).unwrap_or(item);
            map_qq_song(inner)
        })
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
    let all = fetch_toplist(top_id(rank_type)).await?;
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
