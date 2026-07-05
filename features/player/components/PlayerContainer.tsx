"use client";

import { useState, useCallback, useEffect } from "react";
import { usePlayerStore, type PlayMode } from "@/stores/player";
import { Heart, Music, ListMusic, Shuffle, Repeat, Repeat1 } from "lucide-react";
import { CoverArt } from "./CoverArt";
import { TrackInfo } from "./TrackInfo";
import { PlaybackControls } from "./PlaybackControls";
import { ProgressBar } from "./ProgressBar";
import { VolumeControl } from "./VolumeControl";
import { PlayListDrawer } from "./PlayListDrawer";
import { ImmersiveView } from "./ImmersiveView";
import { LiquidGlass } from "@/components/ui/LiquidGlass";
import { GlassIcon } from "@/components/ui";
import "../styles/glass.css";

interface PlayerContainerProps {
  audioRef?: React.RefObject<HTMLAudioElement | null>;
}

/**
 * 播放器主容器组件
 * 采用液态玻璃设计风格，固定在页面底部
 * 参考 Mineradio 的三栏布局
 */
export function PlayerContainer({ audioRef }: PlayerContainerProps) {
  const {
    current,
    isPlaying,
    playMode,
    setPlayMode,
    showLyrics,
    setShowLyrics,
    manualPlayTriggered,
    resetManualPlayTriggered,
  } = usePlayerStore();
  const [isPlayListOpen, setIsPlayListOpen] = useState(false);

  // 监听手动播放事件，自动打开沉浸式视图
  useEffect(() => {
    if (manualPlayTriggered && current && !showLyrics) {
      setShowLyrics(true);
      resetManualPlayTriggered();
    }
  }, [manualPlayTriggered, current, showLyrics, setShowLyrics, resetManualPlayTriggered]);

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

  // 处理封面/歌曲信息点击，打开沉浸模式
  const handleTrackInfoClick = useCallback(() => {
    console.log('点击了封面/歌曲信息', { current: !!current, showLyrics });
    if (!current) return;
    setShowLyrics(true);
  }, [current, setShowLyrics]);

  // 关闭歌词页面
  const handleCloseLyrics = useCallback(() => {
    setShowLyrics(false);
  }, [setShowLyrics]);

  return (
    <>
      <div className="fixed bottom-2 left-0 right-0 z-50 select-none">
        {/* 播放器主容器 */}
        <div className="relative mx-auto w-full px-4 ">
          {/* 液态玻璃背景 */}
          <LiquidGlass borderRadius={12}>
            {/* 进度条 - 顶部 */}
            <div className="px-4 pt-1.5">
              <ProgressBar />
            </div>

            {/* 三栏控制布局 */}
            <div className="grid grid-cols-3 items-center px-4 pb-2 pt-1">
              {/* 左侧：封面 + 歌曲信息（点击打开沉浸模式） */}
              <div
                className={`flex items-center gap-1.5 ${current ? "cursor-pointer" : ""}`}
                onClick={handleTrackInfoClick}
                role={current ? "button" : undefined}
                tabIndex={current ? 0 : undefined}
                onKeyDown={(e) => {
                  if (current && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    handleTrackInfoClick();
                  }
                }}
              >
                <CoverArt cover={current?.cover} isPlaying={isPlaying} />
                {current ? (
                  <TrackInfo track={current} />
                ) : (
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-muted-foreground">未播放</span>
                    <span className="text-[10px] text-muted-foreground">--</span>
                  </div>
                )}
              </div>

              {/* 中间：播放控制 */}
              <div className="flex items-center justify-center gap-1">
                <GlassIcon icon={Heart} size="sm" title="红心喜欢" />
                <PlaybackControls />
                <GlassIcon
                  icon={getPlayModeIcon()}
                  size="sm"
                  active={playMode !== "顺序播放"}
                  onClick={togglePlayMode}
                  title={playMode}
                />
              </div>

              {/* 右侧：功能按钮 */}
              <div className="flex items-center justify-end gap-2 h-full">
                {/* 桌面歌词按钮（暂时预留） */}
                <GlassIcon
                  icon={Music}
                  size="sm"
                  title="桌面歌词"
                  className={!current ? "opacity-50 cursor-not-allowed" : ""}
                />
                <div data-playlist-trigger className="flex items-center">
                  <GlassIcon
                    icon={ListMusic}
                    size="sm"
                    onClick={() => setIsPlayListOpen(!isPlayListOpen)}
                    title="播放队列"
                  />
                </div>
                <VolumeControl />
              </div>
            </div>
          </LiquidGlass>
        </div>

        {/* 播放列表抽屉 */}
        <PlayListDrawer
          isOpen={isPlayListOpen}
          onClose={() => setIsPlayListOpen(false)}
        />
      </div>

      {/* 沉浸式视图（全屏 Three.js 场景） */}
      <ImmersiveView
        visible={showLyrics}
        onClose={handleCloseLyrics}
        audioRef={audioRef}
      />
    </>
  );
}
