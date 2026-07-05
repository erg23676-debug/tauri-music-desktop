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
async fn fetch_playlist(playlist_id: i64) -> Result<(Vec<SearchSong>, String), String> {
    use crate::utils::logger;
    let ts = timestamp();
    let json = netease_post_json(
        "https://music.163.com/api/playlist/detail",
        &format!("id={}&timestamp={}", playlist_id, ts),
    )
    .await?;

    // 检查 API 返回结构
    let result = json.get("result");
    let tracks = result.and_then(|v| v.get("tracks"));
    let songs_raw = tracks
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    // 获取描述信息
    let description = result
        .and_then(|v| v.get("description"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    // 记录调试信息
    if songs_raw.is_empty() {
        logger::warn(
            "netease",
            &format!(
                "榜单歌单 {} 返回空数据: result={}, tracks={}",
                playlist_id,
                result.is_some(),
                tracks.is_some()
            ),
        );
        // 记录完整的 API 响应结构
        if let Some(json_obj) = json.as_object() {
            logger::warn(
                "netease",
                &format!("API 响应字段: {:?}", json_obj.keys().collect::<Vec<_>>()),
            );
        }
        // 如果 result 存在但 tracks 不存在，检查是否有其他字段
        if let Some(result_obj) = result {
            if let Some(result_map) = result_obj.as_object() {
                logger::warn(
                    "netease",
                    &format!("result 字段: {:?}", result_map.keys().collect::<Vec<_>>()),
                );
            }
        }
        // 如果没有 result 字段，检查是否有其他错误信息
        let code = json.get("code").and_then(|v| v.as_i64()).unwrap_or(0);
        let msg = json.get("msg").and_then(|v| v.as_str()).unwrap_or("");
        if code != 200 {
            logger::warn(
                "netease",
                &format!("API 错误: code={}, msg={}", code, msg),
            );
        }
    }

    let songs: Vec<SearchSong> = songs_raw
        .iter()
        .filter_map(|s| map_netease_song(s))
        .collect();

    Ok((songs, description))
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
    let (all, description) = fetch_playlist(playlist_id(rank_type)).await?;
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
        description,
        page,
        page_size,
        total,
        songs,
    })
}
