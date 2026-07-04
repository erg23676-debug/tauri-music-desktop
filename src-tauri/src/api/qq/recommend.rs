//! QQ 音乐推荐：新歌榜 / 热歌榜（各自独立函数，前端按需调用）。

use crate::api::{RecommendSection, SearchSong};
use super::{map_qq_song, qq_musicu_post};

/// 从 musicu ToplistInfoServer 拉取单个榜单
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

/// 新歌榜（topId=27）
pub async fn new_songs() -> Result<RecommendSection, String> {
    let songs = fetch_toplist(27).await?;
    Ok(RecommendSection {
        kind: "new_songs".to_string(),
        title: "新歌榜".to_string(),
        subtitle: "QQ 音乐新歌".to_string(),
        songs,
    })
}

/// 热歌榜（topId=4）
pub async fn hot_songs() -> Result<RecommendSection, String> {
    let songs = fetch_toplist(4).await?;
    Ok(RecommendSection {
        kind: "hot_songs".to_string(),
        title: "热歌榜".to_string(),
        subtitle: "QQ 音乐热歌".to_string(),
        songs,
    })
}
