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
    /// 付费类型：0=免费, 1=VIP, 4/8=付费专辑, 2=数字专辑等；具体取值见各音源
    #[serde(default)]
    pub fee: u32,
    /// 是否需要 VIP 才能播放
    #[serde(default)]
    pub vip: bool,
    /// 标称音质描述（如 "无损 FLAC" / "超高"），无数据时为空
    #[serde(default)]
    pub quality: String,
}

/// 播放限制分类，对应原 server.js 的 classifyQQ/NeteasePlaybackRestriction
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaybackRestriction {
    pub category: String,
    pub action: String,
    pub message: String,
    pub provider: String,
}

/// 获取播放链接的结构化返回值
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SongUrlResult {
    /// 播放链接，成功时为非空 URL，失败时为空字符串
    pub url: String,
    pub success: bool,
    /// 失败时的限制信息；成功时为 None
    pub restriction: Option<PlaybackRestriction>,
}

/// 搜索联想条目
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchSuggestion {
    /// 关键词文本（前端可直接显示并点击二次搜索）
    pub keyword: String,
    /// 命中类型，如 "song" / "singer" / "album" / "default"
    pub kind: String,
    /// 对应平台 ID（若该联想项为单曲），便于直接播放/跳转
    pub platform_id: String,
    pub provider: String,
}
/// 推荐板块类型
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecommendSection {
    /// 板块标识：daily_songs / new_songs / new_album / hot_songs / top_list 等
    pub kind: String,
    /// 板块标题（中文，前端可直接显示）
    pub title: String,
    /// 板块副标题（可选）
    #[serde(default)]
    pub subtitle: String,
    /// 板块包含的歌曲列表（统一为 SearchSong）
    pub songs: Vec<SearchSong>,
}

/// 统一的用户代理
pub const DEFAULT_USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/// 构造当前位置下 provider 的 reqwest Client；若希望复用可后续改为单例
pub fn build_client(provider: &str) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("[{}] 创建客户端失败: {}", provider, e))
}

/// 读取本地 cookie，失败时返回空字符串（不阻断请求）
pub fn load_cookie(provider: &str) -> String {
    crate::cookie::get_cookie(provider).unwrap_or_default()
}

/// 搜索歌曲：按指定音源 provider 分发到对应平台，只返回该平台的结果。
/// provider: "qq" | "netease"
pub async fn search_songs(
    keyword: &str,
    page: i32,
    page_size: i32,
    provider: &str,
) -> Result<Vec<SearchSong>, String> {
    match provider {
        "qq" => qq::search(keyword, page, page_size).await,
        "netease" => netease::search(keyword, page, page_size).await,
        _ => Err(format!("[api] 不支持的音源: {}", provider)),
    }
}

/// 搜索联想（搜索建议）
pub async fn search_suggestions(
    keyword: &str,
    provider: &str,
) -> Result<Vec<SearchSuggestion>, String> {
    match provider {
        "qq" => qq::search_suggestions(keyword).await,
        "netease" => netease::search_suggestions(keyword).await,
        _ => Err(format!("[api] 不支持的音源: {}", provider)),
    }
}

/// 获取播放链接（结构化结果，包含限制分类）
/// provider: "qq" | "netease"
/// platform_id: 平台内的歌曲 ID
pub async fn get_song_url(provider: &str, platform_id: &str) -> Result<SongUrlResult, String> {
    let cookie = load_cookie(provider);
    match provider {
        "qq" => qq::get_song_url(platform_id, &cookie).await,
        "netease" => netease::get_song_url(platform_id, &cookie).await,
        _ => Err(format!("[api] 不支持的音源: {}", provider)),
    }
}

/// 推荐首页：返回多个板块（每日推荐 / 最新音乐 / 新歌榜 / 热歌榜 等）。
/// provider: "qq" | "netease"
pub async fn recommend_home(provider: &str) -> Result<Vec<RecommendSection>, String> {
    match provider {
        "qq" => qq::recommend_home().await,
        "netease" => netease::recommend_home().await,
        _ => Err(format!("[api] 不支持的音源: {}", provider)),
    }
}
