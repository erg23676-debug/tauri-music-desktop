//! 排行榜命令：统一的分页榜单接口。
//! 参数 provider（音源）+ rankType（榜单类型）+ page + pageSize。
//! 后端先拉取榜单全量（有序列表），再按 page / pageSize 切片返回。
//!
//! rankType 取值：
//! - "surge"  飙升榜
//! - "new"    新歌榜
//! - "origin" 原创榜
//! - "hot"    热歌榜
//!
//! 首页场景：前端并行调用四种 rankType、page=1、pageSize=5 即可拿到四个板块的预览数据。

use crate::api::{self, RankListResult, RankType};

/// 排行榜分页查询
#[tauri::command]
pub async fn rank_list(
    provider: String,
    rank_type: String,
    page: Option<i32>,
    page_size: Option<i32>,
) -> Result<RankListResult, String> {
    // page / pageSize 缺省值：默认第 1 页、每页 20 条
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(20);
    let rt = RankType::parse(&rank_type)?;
    api::rank_list(&provider, rt, page, page_size).await
}
