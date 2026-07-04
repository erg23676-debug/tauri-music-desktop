"use client";

import { useState } from "react";
import Link from "next/link";
import { Play, Pause, Crown, ChevronRight } from "lucide-react";
import { LiquidGlass } from "@/components/ui";
import { getCoverUrl } from "@/config/env";
import { usePlayerStore } from "@/stores/player";
import type { RankListResult, SearchSong } from "@/lib/tauri/commands";

interface RankCardProps {
  rank: RankListResult;
  onPlay: (song: SearchSong, sectionSongs: SearchSong[]) => void;
}

/**
 * 单个榜单卡片（首页四宫格之一）。
 * 布局：标题行（左标题 + 右"刚刚更新"），下方左侧叠放专辑封面 + 播放按钮，右侧5行歌曲。
 * 点击封面播放按钮：从第一首开始播放，整榜歌曲加入播放队列。
 */
export function RankCard({ rank, onPlay }: RankCardProps) {
  const { title, songs } = rank;
  const detailHref = `/home/detail?type=rank&id=${rank.rank_type}`;
  const top5 = songs.slice(0, 5);
  const coverStack = songs.slice(0, 3);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const current = usePlayerStore((s) => s.current);

  /** 当前卡片是否正在播放（检查当前歌曲是否属于本榜单） */
  const isThisPlaying =
    isPlaying && current && songs.some((s) => s.id === current.id);

  const handlePlayClick = () => {
    if (isThisPlaying) {
      usePlayerStore.getState().toggle();
    } else if (top5.length > 0) {
      onPlay(top5[0], top5);
    }
  };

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

        {/* 内容区：左侧封面叠放 + 播放按钮 + 右侧歌曲列表 */}
        <div className="flex items-start gap-3">
          {/* 左侧：封面叠放 + 播放按钮 */}
          <div className="relative h-[80px] w-[80px] flex-shrink-0">
            {coverStack.map((song, idx) => {
              const offset = idx * 6;
              return (
                <div
                  key={song.id}
                  className="absolute left-0 top-0 overflow-hidden rounded-md shadow-md"
                  style={{
                    width: `${80 - offset * 2}px`,
                    height: `${80 - offset * 2}px`,
                    transform: `translateX(${offset}px) translateY(${offset}px)`,
                    zIndex: coverStack.length - idx,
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

            {/* 播放按钮：居中覆盖在封面最上层 */}
            <button
              type="button"
              onClick={handlePlayClick}
              className="absolute inset-0 z-10 flex cursor-pointer items-center justify-center"
              aria-label={isThisPlaying ? `暂停${title}` : `播放${title}`}
            >
              <LiquidGlass borderRadius={999}>
                <div className="flex h-10 w-10 items-center justify-center">
                  {isThisPlaying ? (
                    <Pause className="h-5 w-5" />
                  ) : (
                    <Play className="h-5 w-5 ml-0.5" />
                  )}
                </div>
              </LiquidGlass>
            </button>
          </div>

          {/* 右侧：歌曲列表（序号 + 歌名 - 歌手） */}
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            {top5.map((song, idx) => {
              const n = idx + 1;
              return (
                <div
                  key={`${song.id}-${idx}`}
                  className="group flex cursor-pointer items-center gap-2"
                  onClick={() => onPlay(song, songs)}
                >
                  <span
                    className={`w-4 flex-shrink-0 text-center text-xs font-bold tabular-nums ${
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
                  <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                    <span className="font-medium">{song.name}</span>
                    <span className="text-muted-foreground">
                      {song.artist ? ` - ${song.artist}` : ""}
                    </span>
                    {song.vip && (
                      <Crown className="ml-0.5 inline-block h-3 w-3 align-middle text-amber-500" />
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