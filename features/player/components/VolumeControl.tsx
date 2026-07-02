"use client";

import { useState, useRef, useCallback } from "react";
import { usePlayerStore } from "@/stores/player";
import { Volume2, VolumeX, Volume1 } from "lucide-react";
import { GlassIcon } from "@/components/ui";

/**
 * 音量控制组件
 * hover时在按钮上方显示音量滑块，点击按钮静音/取消静音
 */
export function VolumeControl() {
  const { volume, isMuted, setVolume, toggleMute } = usePlayerStore();
  const [isHovered, setIsHovered] = useState(false);
  const hideTimeoutRef = useRef<NodeJS.Timeout | null>(null);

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
  const currentVolume = isMuted ? 0 : Math.round(volume);
  const sliderBackground = `linear-gradient(to right, var(--primary) 0%, var(--primary) ${currentVolume}%, rgba(0, 0, 0, 0.2) ${currentVolume}%, rgba(0, 0, 0, 0.2) 100%)`;

  const handleMouseEnter = useCallback(() => {
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
    setIsHovered(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    hideTimeoutRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 300);
  }, []);

  return (
    <div 
      className="relative flex items-center h-full select-none"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* 静音按钮 */}
      <GlassIcon
        icon={getVolumeIcon()}
        size="sm"
        onClick={toggleMute}
        title={isMuted ? "取消静音" : "静音"}
      />

      {/* 悬浮音量滑块 */}
      {isHovered && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 rounded-lg shadow-lg bg-white/90 dark:bg-gray-800/90 backdrop-blur-md border border-white/50 dark:border-gray-700/50 z-[80]">
          <div className="flex flex-col items-center gap-1 p-2">
            <span className="text-[10px] glass-text-primary">{currentVolume}%</span>
            <div className="w-6 h-24 flex items-center justify-center">
              <input
                type="range"
                min="0"
                max="100"
                value={currentVolume}
                onChange={handleVolumeChange}
                className="glass-slider-vertical"
                style={{ background: sliderBackground }}
                title={`音量: ${currentVolume}%`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
