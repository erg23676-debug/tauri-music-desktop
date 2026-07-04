//! 网易云推荐：每日推荐 / 最新音乐 / 热歌榜（各自独立函数，前端按需调用）。

use crate::api::{RecommendSection, SearchSong};
use super::{map_netease_song, netease_post_json};

/// 当前时间戳（毫秒）
fn timestamp() -> String {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis().to_string())
        .unwrap_or_else(|_| "0".to_string())
}

/// 每日推荐（需登录 cookie；未登录返回空）
pub async fn daily_songs() -> Result<RecommendSection, String> {
    let ts = timestamp();
    let json = netease_post_json(
        "https://music.163.com/api/v3/discovery/recommend/songs",
        &format!("timestamp={}", ts),
    )
    .await?;

    let songs_raw = json
        .get("data")
        .and_then(|v| v.get("dailySongs").or(v.get("recommend")))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let songs: Vec<SearchSong> = songs_raw
        .iter()
        .filter_map(|s| map_netease_song(s))
        .collect();

    Ok(RecommendSection {
        kind: "daily_songs".to_string(),
        title: "每日推荐".to_string(),
        subtitle: "根据你的口味每日更新".to_string(),
        songs,
    })
}

/// 最新音乐（新歌速递，无需登录）
pub async fn new_songs() -> Result<RecommendSection, String> {
    let ts = timestamp();
    let json = netease_post_json(
        "https://music.163.com/api/personalized/newsong",
        &format!("limit=50&timestamp={}", ts),
    )
    .await?;

    let songs_raw = json
        .get("result")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    // newsong 每项是 { song: {...} }
    let songs: Vec<SearchSong> = songs_raw
        .iter()
        .filter_map(|item| {
            let inner = item.get("song").unwrap_or(item);
            map_netease_song(inner)
        })
        .collect();

    Ok(RecommendSection {
        kind: "new_songs".to_string(),
        title: "最新音乐".to_string(),
        subtitle: "新歌速递".to_string(),
        songs,
    })
}

/// 热歌榜（排行榜 id=3778678，无需登录）
pub async fn hot_songs() -> Result<RecommendSection, String> {
    let ts = timestamp();
    let json = netease_post_json(
        "https://music.163.com/api/playlist/detail",
        &format!("id=3778678&timestamp={}", ts),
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

    Ok(RecommendSection {
        kind: "hot_songs".to_string(),
        title: "热歌榜".to_string(),
        subtitle: "网易云热歌".to_string(),
        songs,
    })
}
