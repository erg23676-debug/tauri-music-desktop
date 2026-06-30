"use client";

import { usePlayerStore } from "@/stores/player";
import { Volume2, VolumeX, Volume1 } from "lucide-react";
import { GlassIcon } from "@/components/ui";

/**
 * 音量控制组件
 * 包含音量滑块和静音切换按钮
 */
export function VolumeControl() {
  const { volume, isMuted, setVolume, toggleMute } = usePlayerStore();

  // 处理音量变化
  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseInt(e.target.value, 10);
    setVolume(newVolume);
  };

  // 获取音量图标
  const getVolumeIcon = () => {
    if (isMuted || volume === 0) {
      return VolumeX;
    }

    if (volume < 50) {
      return Volume1;
    }

    return Volume2;
  };

  // 计算滑块背景渐变
  const currentVolume = isMuted ? 0 : volume;
  const sliderBackground = `linear-gradient(to right, var(--primary) 0%, var(--primary) ${currentVolume}%, rgba(0, 0, 0, 0.2) ${currentVolume}%, rgba(0, 0, 0, 0.2) 100%)`;

  return (
    <div className="flex items-center gap-1.5 select-none">
      {/* 静音按钮 */}
      <GlassIcon
        icon={getVolumeIcon()}
        size="sm"
        onClick={toggleMute}
        title={isMuted ? "取消静音" : "静音"}
      />

      {/* 音量滑块 */}
      <div className="w-20">
        <input
          type="range"
          min="0"
          max="100"
          value={currentVolume}
          onChange={handleVolumeChange}
          className="glass-slider"
          style={{ background: sliderBackground }}
          title={`音量: ${currentVolume}%`}
        />
      </div>
    </div>
  );
}
