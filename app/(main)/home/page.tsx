"use client";

import { Sparkles, RefreshCw } from "lucide-react";
import { useRank, RankGrid } from "@/features/rank";

/**
 * /home 首页 = 排行榜页。
 * 展示四个排行榜：飙升榜 / 新歌榜 / 原创榜 / 热歌榜（2×2 网格）。
 * 板块内容随当前音源（provider）变化，切换音源自动重新拉取。
 */
export default function HomePage() {
  const { ranks, loading, provider, refresh, playSong } = useRank();

  return (
    <div className="p-6">
      {/* 标题区 */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-semibold text-foreground">排行榜</h1>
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
      {loading && ranks.length === 0 && (
        <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
          <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
          加载排行榜中...
        </div>
      )}

      {/* 无数据（非加载状态） */}
      {!loading && ranks.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Sparkles className="mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">暂无排行榜数据</p>
          <p className="mt-1 text-xs text-muted-foreground/70">
            切换音源或稍后刷新试试
          </p>
        </div>
      )}

      {/* 四个榜单（2×2 网格） */}
      <RankGrid ranks={ranks} onPlay={playSong} />
    </div>
  );
}
