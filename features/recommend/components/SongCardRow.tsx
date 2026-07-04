"use client";

import { Play, Crown } from "lucide-react";
import { getCoverUrl } from "@/config/env";
import type { SearchSong } from "@/lib/tauri/commands";

interface SongCardRowProps {
  songs: SearchSong[];
  onPlay: (song: SearchSong) => void;
}

/**
 * 大封面卡片横滑列表（用于「每日推荐」「最新音乐」等精选板块）。
 * 每张卡片：方形大封面 + 歌名 + 歌手，横向滚动，hover 浮现播放按钮。
 */
export function SongCardRow({ songs, onPlay }: SongCardRowProps) {
  if (songs.length === 0) return null;

  return (
    <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
      {songs.map((song, idx) => (
        <div
          key={`${song.id}-${idx}`}
          className="group w-32 flex-shrink-0 cursor-pointer"
          onClick={() => onPlay(song)}
        >
          {/* 封面 */}
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-muted shadow-sm">
            {song.cover ? (
              <img
                src={getCoverUrl(song.cover)}
                alt={song.name}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <Play className="h-7 w-7" />
              </div>
            )}
            {/* hover 播放按钮 */}
            <div className="absolute bottom-1.5 right-1.5 flex h-8 w-8 translate-y-1 items-center justify-center rounded-full bg-primary/90 text-primary-foreground opacity-0 shadow-md transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
              <Play className="h-4 w-4" fill="currentColor" />
            </div>
          </div>

          {/* 文案 */}
          <div className="mt-1.5 px-0.5">
            <p className="flex items-center gap-1 truncate text-xs font-medium text-foreground">
              <span className="truncate">{song.name}</span>
              {song.vip && (
                <Crown className="h-2.5 w-2.5 flex-shrink-0 text-amber-500" />
              )}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {song.artist || "未知歌手"}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
