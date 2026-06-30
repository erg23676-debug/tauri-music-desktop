"use client";

import type { Track } from "../types";

interface TrackInfoProps {
  /** 当前播放的曲目 */
  track: Track;
}

/**
 * 歌曲信息组件
 * 显示歌曲标题和歌手名称，支持长文本滚动
 */
export function TrackInfo({ track }: TrackInfoProps) {
  return (
    <div className="min-w-0 max-w-[120px]">
      {/* 歌曲标题 */}
      <div className="group relative overflow-hidden">
        <h3 className="truncate text-xs font-semibold glass-text-primary leading-tight">
          {track.title}
        </h3>
        {/* 长文本滚动提示 */}
        <div className="absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
      </div>

      {/* 歌手名称 */}
      <div className="group relative overflow-hidden mt-0.5">
        <p className="truncate text-[10px] glass-text-secondary">
          {track.artist}
        </p>
        {/* 长文本滚动提示 */}
        <div className="absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
    </div>
  );
}