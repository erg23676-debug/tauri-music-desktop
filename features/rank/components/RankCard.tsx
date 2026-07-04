"use client";

import Link from "next/link";
import { Crown, ChevronRight } from "lucide-react";
import { LiquidGlass } from "@/components/ui";
import { getCoverUrl } from "@/config/env";
import type { RankListResult, SearchSong } from "@/lib/tauri/commands";

interface RankCardProps {
  rank: RankListResult;
  onPlay: (song: SearchSong, sectionSongs: SearchSong[]) => void;
}

/**
 * 单个榜单卡片（首页四宫格之一）。
 * 布局：标题行（左标题 + 右"刚刚更新"），下方左侧叠放专辑封面，右侧3行歌曲。
 * 标题行可点击跳转到详情页查看完整榜单。
 */
export function RankCard({ rank, onPlay }: RankCardProps) {
  const { title, songs } = rank;
  const detailHref = `/home/detail?type=rank&id=${rank.rank_type}`;
  const top3 = songs.slice(0, 3);

  return (
    <LiquidGlass borderRadius={12} className="w-full overflow-hidden">
      <section className="overflow-hidden p-4">
        {/* 标题行：左标题 + 右"刚刚更新" */}
        <Link
          href={detailHref}
          className="group mb-3 flex cursor-pointer items-center justify-between"
        >
          <h3 className="text-base font-bold text-foreground">{title}</h3>
          <span className="flex items-center gap-1 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
            刚刚更新
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        {/* 内容区：左侧封面叠放 + 右侧歌曲列表 */}
        <div className="flex items-start gap-3">
          {/* 左侧：3张封面叠放 */}
          <div className="relative h-[76px] w-[76px] flex-shrink-0">
            {top3.map((song, idx) => {
              const offset = idx * 8;
              return (
                <div
                  key={song.id}
                  className="absolute left-0 top-0 overflow-hidden rounded-md shadow-md"
                  style={{
                    width: `${76 - offset * 1.5}px`,
                    height: `${76 - offset * 1.5}px`,
                    transform: `translateX(${offset}px) translateY(${offset}px)`,
                    zIndex: top3.length - idx,
                  }}
                >
                  {song.cover ? (
                    <img
                      src={getCoverUrl(song.cover)}
                      alt={song.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-muted text-xs text-muted-foreground">
                      ♪
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 右侧：歌曲列表（序号 + 歌名 - 歌手） */}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {top3.map((song, idx) => {
              const n = idx + 1;
              return (
                <div
                  key={`${song.id}-${idx}`}
                  className="group flex cursor-pointer items-center gap-2"
                  onClick={() => onPlay(song, songs)}
                >
                  <span
                    className={`w-4 flex-shrink-0 text-center text-sm font-bold tabular-nums ${
                      n === 1
                        ? "text-amber-500"
                        : n === 2
                          ? "text-slate-400"
                          : n === 3
                            ? "text-orange-600"
                            : "text-muted-foreground"
                    }`}
                  >
                    {n}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                    <span className="font-medium">{song.name}</span>
                    <span className="text-muted-foreground">
                      {song.artist ? ` - ${song.artist}` : ""}
                    </span>
                    {song.vip && (
                      <Crown className="ml-1 inline-block h-3 w-3 align-middle text-amber-500" />
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </LiquidGlass>
  );
}