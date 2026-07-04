use crate::api::{self, RecommendSection};

/// 推荐首页（按 provider 指定平台：QQ 音乐 / 网易云）
#[tauri::command]
pub async fn recommend_home(provider: String) -> Result<Vec<RecommendSection>, String> {
    api::recommend_home(&provider).await
}
