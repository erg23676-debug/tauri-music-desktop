"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { Play, Clock, Crown, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { LiquidGlass } from "@/components/ui";
import { getCoverUrl } from "@/config/env";
import { formatDuration, providerLabel } from "@/features/search/types";
import { useSectionDetail } from "@/features/detail";
import type { SectionCategory, SearchSong } from "@/lib/tauri/commands";

/**
 * 板块详情内容。
 * 路由查询参数：?type=rank&id=surge  或  ?type=section&id=daily_songs
 *   - type=rank    → 排行榜（走 rankList 分页接口，支持翻页）
 *   - type=section → 推荐板块（走 recommend_section 全量接口，不支持翻页）
 *
 * 不同平台的接口语义不一致：排行榜是固定有序列表支持翻页，
 * 每日推荐/最新音乐是算法生成的一次性列表，这里按 type 派发并在 hook 层归一化。
 * 每行歌曲均使用 LiquidGlass 液态玻璃，行间留缝透出背景。
 */
export default function SectionDetailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const category = (searchParams.get("type") ?? "section") as SectionCategory;
  const id = searchParams.get("id") ?? "";

  const {
    detail,
    loading,
    page,
    nextPage,
    prevPage,
    goToPage,
    refresh,
    playSong,
  } = useSectionDetail({ category, id });

  const songs: SearchSong[] = detail?.songs ?? [];

  // 全局序号：分页时第 2 页的第 1 首是第 21 名
  const rankBase = useMemo(() => {
    if (!detail || !detail.pageable) return 0;
    return (detail.page - 1) * detail.pageSize;
  }, [detail]);

  const handlePlayAll = () => {
    if (songs.length > 0) playSong(songs[0], songs);
  };

  // 翻页器信息（仅 rank 类有）
  const totalPages = detail?.pageable
    ? Math.max(1, Math.ceil(detail.total / detail.pageSize))
    : 1;

  const rankClass = (rank: number) => {
    if (rank === 1) return "text-amber-500";
    if (rank === 2) return "text-slate-400";
    if (rank === 3) return "text-orange-600";
    return "text-muted-foreground";
  };

  if (!detail && !loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <p className="text-sm text-muted-foreground">未找到该板块</p>
        <button
          type="button"
          onClick={() => router.replace("/home")}
          className="mt-3 text-xs text-primary hover:underline"
        >
          返回首页
        </button>
      </div>
    );
  }

  return (
    <div className="pt-6">
      {/* 头部：标题 + 副信息 + 操作按钮 */}
      <div className="mb-4 flex items-center justify-between px-2">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold text-foreground">
            {detail?.title ?? "加载中"}
          </h1>
          <span className="text-sm text-muted-foreground">{detail?.subtitle}</span>
          {(detail?.subtitle || detail?.total) && (
            <p className="mt-1 text-sm text-muted-foreground">
              {detail?.subtitle ? `${detail.subtitle} · ` : ""}
              {detail?.total ?? songs.length} 首
              {detail?.pageable ? `（第 ${page}/${totalPages} 页）` : ""}
            </p>
          )}
        </div>

        <div className="flex flex-shrink-0 items-center gap-2">
          {/* 刷新 */}
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>

          {/* 播放全部 */}
          {songs.length > 0 && (
            <LiquidGlass borderRadius={999}>
              <button
                type="button"
                onClick={handlePlayAll}
                className="flex cursor-pointer items-center gap-1.5 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:text-primary"
              >
                <Play className="h-4 w-4" fill="currentColor" />
                播放全部
              </button>
            </LiquidGlass>
          )}
        </div>
      </div>

      {/* 加载中（无数据时） */}
      {loading && songs.length === 0 && (
        <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
          <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
          加载中...
        </div>
      )}

      {/* 歌曲列表：每行独立 LiquidGlass，行间留缝 */}
      {songs.length > 0 && (
        <div className="space-y-1.5">
          {songs.map((song, idx) => {
            const rank = rankBase + idx + 1;
            return (
              <LiquidGlass key={`${song.id}-${idx}`} borderRadius={12}>
                <div
                  className="group flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:text-primary"
                  onClick={() => playSong(song, songs)}
                >
                  {/* 序号 */}
                  <span
                    className={`w-6 flex-shrink-0 text-center text-sm font-bold tabular-nums ${rankClass(rank)}`}
                  >
                    {rank}
                  </span>

                  {/* 封面 */}
                  <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-md bg-muted">
                    {song.cover ? (
                      <img
                        src={getCoverUrl(song.cover)}
                        alt={song.name}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Play className="h-4 w-4" />
                      </div>
                    )}
                  </div>

                  {/* 歌名 + 歌手 */}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate text-sm font-medium text-foreground">
                      <span className="truncate">{song.name}</span>
                      {song.vip && (
                        <Crown className="h-3 w-3 flex-shrink-0 text-amber-500" />
                      )}
                      {song.quality && (
                        <span className="rounded bg-blue-100 px-1 text-[10px] text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                          {song.quality}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {song.artist || "未知歌手"}
                      {song.album ? ` · ${song.album}` : ""}
                    </p>
                  </div>

                  {/* 平台标签 */}
                  <span
                    className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] ${
                      song.provider === "qq"
                        ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                        : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                    }`}
                  >
                    {providerLabel(song.provider)}
                  </span>

                  {/* 时长 */}
                  <span className="flex flex-shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {formatDuration(song.duration)}
                  </span>

                  {/* hover 播放按钮 */}
                  <LiquidGlass
                    borderRadius={999}
                    className="flex-shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playSong(song, songs);
                      }}
                      className="cursor-pointer rounded-full p-1.5 text-foreground transition-all hover:text-primary"
                      aria-label="播放"
                    >
                      <Play className="h-3.5 w-3.5" fill="currentColor" />
                    </button>
                  </LiquidGlass>
                </div>
              </LiquidGlass>
            );
          })}
        </div>
      )}

      {/* 翻页器（仅 rank 类且总数超过一页时显示） */}
      {detail?.pageable && totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={prevPage}
            disabled={page <= 1 || loading}
            className="flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            上一页
          </button>

          <span className="min-w-[80px] text-center text-xs tabular-nums text-muted-foreground">
            {page} / {totalPages}
          </span>

          <button
            type="button"
            onClick={nextPage}
            disabled={page >= totalPages || loading}
            className="flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
          >
            下一页
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
