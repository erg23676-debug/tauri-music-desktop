"use client";

import { usePlayerStore, type PlayMode } from "@/stores/player";
import {
  Shuffle,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Play,
  Pause,
} from "lucide-react";
import { GlassIcon } from "@/components/ui";

/**
 * 播放控制组件
 * 包含播放/暂停、上一首、下一首、随机播放、循环播放按钮
 */
export function PlaybackControls() {
  const { isPlaying, toggle, playNext, playPrevious, playMode, setPlayMode } =
    usePlayerStore();

  // 切换播放模式
  const togglePlayMode = () => {
    const modes: PlayMode[] = ["顺序播放", "随机播放", "单曲循环"];
    const currentIndex = modes.indexOf(playMode);
    const nextIndex = (currentIndex + 1) % modes.length;
    setPlayMode(modes[nextIndex]);
  };

  // 获取播放模式图标
  const getPlayModeIcon = () => {
    switch (playMode) {
      case "随机播放":
        return Shuffle;
      case "单曲循环":
        return Repeat1;
      default:
        return Repeat;
    }
  };

  return (
    <div className="flex items-center gap-2">
      {/* 播放模式按钮 */}
      <GlassIcon
        icon={getPlayModeIcon()}
        size="md"
        active={playMode !== "顺序播放"}
        onClick={togglePlayMode}
        title={playMode}
      />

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
          <Pause className="h-6 w-6" />
        ) : (
          <Play className="h-6 w-6 ml-0.5" />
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