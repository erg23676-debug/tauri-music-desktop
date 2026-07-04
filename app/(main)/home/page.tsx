"use client";

import { Sparkles, RefreshCw } from "lucide-react";
import { useRecommend, RecommendSectionView } from "@/features/recommend";

/**
 * /home 首页 = 推荐页。
 * 展示多个推荐板块：每日推荐 / 最新音乐 / 新歌榜 / 热歌榜 等。
 * 板块内容随当前音源（provider）变化，切换音源自动重新拉取。
 * 不同板块使用不同布局（横滑大卡片 / 排行榜列表），避免视觉单调。
 */
export default function HomePage() {
  const { sections, loading, provider, refresh, playSong } = useRecommend();

  return (
    <div className="p-6">
      {/* 标题区 */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-semibold text-foreground">推荐</h1>
          <span className="text-sm text-muted-foreground">
            · {provider === "qq" ? "QQ音乐" : "网易云"}
          </span>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          刷新
        </button>
      </div>

      {/* 加载中 */}
      {loading && sections.length === 0 && (
        <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
          <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
          加载推荐中...
        </div>
      )}

      {/* 无数据（非加载状态） */}
      {!loading && sections.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Sparkles className="mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">暂无推荐数据</p>
          <p className="mt-1 text-xs text-muted-foreground/70">
            切换音源或稍后刷新试试
          </p>
        </div>
      )}

      {/* 板块列表（按 kind 自动选择不同布局） */}
      {sections.map((section, i) => (
        <RecommendSectionView
          key={`${section.kind}-${i}`}
          section={section}
          onPlay={playSong}
        />
      ))}
    </div>
  );
}
