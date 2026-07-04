use crate::api::{self, RecommendSection};

/// 推荐板块：按 provider + kind 拉取单个板块的全部歌曲。
/// 不分页、不截断——后端返回多少前端就展示多少。
/// kind: "daily_songs" / "new_songs" / "hot_songs"
#[tauri::command]
pub async fn recommend_section(
    provider: String,
    kind: String,
) -> Result<RecommendSection, String> {
    api::recommend_section(&provider, &kind).await
}
