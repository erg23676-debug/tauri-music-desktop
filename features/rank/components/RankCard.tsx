"use client";

import Link from "next/link";
import { Play, Crown, ChevronRight } from "lucide-react";
import { LiquidGlass } from "@/components/ui";
import type { RankListResult, SearchSong } from "@/lib/tauri/commands";

interface RankCardProps {
  rank: RankListResult;
  onPlay: (song: SearchSong, sectionSongs: SearchSong[]) => void;
}

/**
 * 单个榜单卡片（首页四宫格之一）。
 * 顶部：榜单标题；下方：前 N 名序号 + 歌名 + 歌手列表，可点击播放。
 * 标题行可点击跳转到详情页 /home/detail?type=rank&id={rankType} 查看完整榜单（支持翻页）。
 * 前 3 名序号高亮（金/银/铜配色）。
 */
export function RankCard({ rank, onPlay }: RankCardProps) {
  const { title, songs } = rank;
  const detailHref = `/home/detail?type=rank&id=${rank.rank_type}`;

  /** 前 3 名的序号配色 */
  const topRankClass = (n: number) => {
    if (n === 1) return "text-amber-500";
    if (n === 2) return "text-slate-400";
    if (n === 3) return "text-orange-600";
    return "text-muted-foreground";
  };

  return (
    <LiquidGlass borderRadius={12} className="w-full">
      <section className="overflow-hidden bg-card/30">
        {/* 标题行 */}
        <Link
          href={detailHref}
          className="group flex cursor-pointer items-center justify-between border-b border-border/30 px-4 py-3 transition-colors hover:bg-muted/40"
        >
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          {songs.length > 0 && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              完整榜单
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          )}
        </Link>

        {/* 歌曲列表 */}
        <div>
          {songs.map((song, idx) => {
            const n = idx + 1;
            return (
              <div
                key={`${song.id}-${idx}`}
                className="group flex cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-muted/40"
                onClick={() => onPlay(song, songs)}
              >
                {/* 排名序号 */}
                <span
                  className={`w-5 flex-shrink-0 text-center text-sm font-bold tabular-nums ${topRankClass(n)}`}
                >
                  {n}
                </span>

                {/* 歌名 + 歌手 */}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-sm font-medium text-foreground">
                    <span className="truncate">{song.name}</span>
                    {song.vip && (
                      <Crown className="h-3 w-3 flex-shrink-0 text-amber-500" />
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {song.artist || "未知歌手"}
                  </p>
                </div>

                {/* 播放按钮（hover 显示） */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlay(song, songs);
                  }}
                  className="flex-shrink-0 rounded-full p-1.5 text-foreground opacity-0 transition-all hover:bg-primary hover:text-primary-foreground group-hover:opacity-100"
                  aria-label="播放"
                >
                  <Play className="h-3.5 w-3.5" fill="currentColor" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </LiquidGlass>
  );
}
