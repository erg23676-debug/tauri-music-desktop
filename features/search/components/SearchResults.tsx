"use client";

import { Play, Clock, Crown } from "lucide-react";
import { getCoverUrl } from "@/config/env";
import type { SearchSong } from "@/lib/tauri/commands";
import { formatDuration, providerLabel } from "../types";

interface SearchResultsProps {
  results: SearchSong[];
  onPlay: (song: SearchSong) => void;
}

/**
 * 搜索结果列表：封面、标题/歌手/专辑、平台与音质标签、时长、播放按钮。
 */
export function SearchResults({ results, onPlay }: SearchResultsProps) {
  if (results.length === 0) return null;

  return (
    <div className="mt-3 max-h-[60vh] overflow-y-auto rounded-lg border">
      {results.map((song) => (
        <div
          key={song.id}
          className="flex items-center gap-3 border-b px-4 py-3 transition-colors last:border-b-0 hover:bg-muted/50"
        >
          <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-md bg-muted">
            {song.cover ? (
              <img
                src={getCoverUrl(song.cover)}
                alt={song.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <Play className="h-5 w-5" />
              </div>
            )}
          </div>

          <div className="min w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
              {song.name}
              {song.vip && (
                <span
                  title="VIP"
                  className="inline-flex items-center gap-0.5 rounded px-1 py-px text-[10px] font-medium text-amber-600 dark:text-amber-400"
                >
                  <Crown className="h-3 w-3" />
                  VIP
                </span>
              )}
              {song.quality && (
                <span className="rounded bg-blue-100 px-1.5 py-px text-[10px] text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                  {song.quality}
                </span>
              )}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {song.artist} · {song.album || "未知专辑"}
            </p>
          </div>

          <span
            className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs ${
              song.provider === "qq"
                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
            }`}
          >
            {providerLabel(song.provider)}
          </span>

          <span className="flex flex-shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {formatDuration(song.duration)}
          </span>

          <button
            type="button"
            onClick={() => onPlay(song)}
            className="flex-shrink-0 rounded-full p-2 text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
            aria-label="播放"
          >
            <Play className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}