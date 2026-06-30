"use client";

import { useState } from "react";
import { Music } from "lucide-react";

interface CoverArtProps {
  /** 封面图片 URL */
  cover?: string;
  /** 是否正在播放 */
  isPlaying: boolean;
}

/**
 * 封面图片组件
 * 显示歌曲封面，支持旋转动画和默认占位图
 */
export function CoverArt({ cover, isPlaying }: CoverArtProps) {
  const [imageError, setImageError] = useState(false);

  // 默认封面占位图
  const defaultCover = (
    <div className="flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br from-primary/20 to-primary/40">
      <Music className="h-6 w-6 text-primary/60" />
    </div>
  );

  return (
    <div className="relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-xl shadow-lg">
      {/* 封面图片容器 */}
      <div className="h-full w-full">
        {cover && !imageError ? (
          <img
            src={cover}
            alt="歌曲封面"
            className="h-full w-full rounded-xl object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          defaultCover
        )}
      </div>

      {/* 播放状态指示器 */}
      {isPlaying && (
        <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/20">
          <div className="flex items-end gap-0.5">
            <div className="h-2 w-0.5 animate-pulse rounded-full bg-white" />
            <div
              className="h-3 w-0.5 animate-pulse rounded-full bg-white"
              style={{ animationDelay: "0.2s" }}
            />
            <div
              className="h-2 w-0.5 animate-pulse rounded-full bg-white"
              style={{ animationDelay: "0.4s" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}