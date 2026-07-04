"use client";

import { Play, Crown } from "lucide-react";
import { getCoverUrl } from "@/config/env";
import type { SearchSong } from "@/lib/tauri/commands";
import { formatDuration } from "@/features/search/types";

interface RankListProps {
  songs: SearchSong[];
  onPlay: (song: SearchSong) => void;
}

/**
 * 排行榜列表：带排名序号、封面、歌名/歌手、时长，hover 显示播放按钮。
 * 用于「热歌榜」「新歌榜」等榜单类板块。
 * 前 3 名序号高亮（金/银/铜配色）。
 */
export function RankList({ songs, onPlay }: RankListProps) {
  if (songs.length === 0) return null;

  /** 前 3 名的序号配色 */
  const topRankClass = (rank: number) => {
    if (rank === 1) return "text-amber-500";
    if (rank === 2) return "text-slate-400";
    if (rank === 3) return "text-orange-600";
    return "text-muted-foreground";
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border/40">
      {songs.map((song, idx) => {
        const rank = idx + 1;
        return (
          <div
            key={`${song.id}-${idx}`}
            className="group flex cursor-pointer items-center gap-3 border-b border-border/30 px-3 py-2 transition-colors last:border-b-0 hover:bg-muted/40"
            onClick={() => onPlay(song)}
          >
            {/* 排名序号 */}
            <span
              className={`w-6 flex-shrink-0 text-center text-sm font-bold tabular-nums ${topRankClass(rank)}`}
            >
              {rank}
            </span>

            {/* 封面 */}
            <div className="relative h-10 w-10 flex-shrink-0 overflow-hidden rounded-md bg-muted">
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
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {song.artist || "未知歌手"}
                {song.album ? ` · ${song.album}` : ""}
              </p>
            </div>

            {/* 时长 */}
            <span className="flex-shrink-0 text-xs tabular-nums text-muted-foreground">
              {formatDuration(song.duration)}
            </span>

            {/* 播放按钮（hover 显示） */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPlay(song);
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
  );
}
