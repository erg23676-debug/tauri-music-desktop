"use client";

import { usePlayerStore } from "@/stores/player";
import {
  SkipBack,
  SkipForward,
  Play,
  Pause,
} from "lucide-react";
import { GlassIcon } from "@/components/ui";

/**
 * 播放控制组件
 * 包含播放/暂停、上一首、下一首按钮
 */
export function PlaybackControls() {
  const { isPlaying, toggle, playNext, playPrevious } =
    usePlayerStore();

  return (
    <div className="flex items-center gap-1">
      {/* 上一首按钮 */}
      <GlassIcon
        icon={SkipBack}
        size="md"
        onClick={playPrevious}
        title="上一首"
      />

      {/* 播放/暂停按钮 - 更大更突出 */}
      <button
        type="button"
        onClick={toggle}
        className="glass-play-button"
        title={isPlaying ? "暂停" : "播放"}
      >
        {isPlaying ? (
          <Pause className="h-5 w-5" />
        ) : (
          <Play className="h-5 w-5 ml-0.5" />
        )}
      </button>

      {/* 下一首按钮 */}
      <GlassIcon
        icon={SkipForward}
        size="md"
        onClick={playNext}
        title="下一首"
      />
    </div>
  );
}