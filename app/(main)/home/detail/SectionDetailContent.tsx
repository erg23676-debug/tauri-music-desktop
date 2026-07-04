"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Play, Clock, Crown } from "lucide-react";
import { LiquidGlass } from "@/components/ui";
import { getCoverUrl } from "@/config/env";
import { formatDuration, providerLabel } from "@/features/search/types";
import { useRecommend, useRecommendStore } from "@/features/recommend";
import type { SearchSong } from "@/lib/tauri/commands";

/**
 * 板块详情内容（从 ?id= 读取板块 kind）。
 * 从全局 recommendStore 读取首页已缓存的板块数据，避免重复请求。
 * 播放全部 + 每行歌曲均使用 LiquidGlass 液态玻璃，行间留缝透出背景。
 */
export default function SectionDetailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";

  const { sections, playSong } = useRecommend();
  const cachedSections = useRecommendStore((s) => s.sections);

  const allSections = sections.length > 0 ? sections : cachedSections;
  const section = allSections.find((s) => s.kind === id);

  // 找不到板块时回首页
  useEffect(() => {
    if (!section && allSections.length > 0) {
      router.replace("/home");
    }
  }, [section, allSections.length, router]);

  if (!section) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
        加载中...
      </div>
    );
  }

  const songs: SearchSong[] = section.songs;

  const handlePlayAll = () => {
    if (songs.length > 0) playSong(songs[0], songs);
  };

  const rankClass = (rank: number) => {
    if (rank === 1) return "text-amber-500";
    if (rank === 2) return "text-slate-400";
    if (rank === 3) return "text-orange-600";
    return "text-muted-foreground";
  };

  return (
    <div className="pt-6">
      {/* 头部：标题 + 播放全部 */}
      <div className="mb-4 px-2 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {section.title}
          </h1>
          {section.subtitle && (
            <p className="mt-1 text-sm text-muted-foreground">
              {section.subtitle} · {songs.length} 首
            </p>
          )}
        </div>

        {/* 播放全部：液态玻璃胶囊 */}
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
      </div>

      {/* 歌曲列表：每行独立 LiquidGlass，行间留缝 */}
      <div className="space-y-1.5">
        {songs.map((song, idx) => {
          const rank = idx + 1;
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

                {/* hover 播放按钮：液态玻璃胶囊，hover 行时浮现 */}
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
    </div>
  );
}
