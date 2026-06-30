"use client";

import { usePlayerStore } from "@/stores/player";
import { Heart, Plus, Music, ListMusic, Maximize } from "lucide-react";
import { CoverArt } from "./CoverArt";
import { TrackInfo } from "./TrackInfo";
import { PlaybackControls } from "./PlaybackControls";
import { ProgressBar } from "./ProgressBar";
import { VolumeControl } from "./VolumeControl";
import { GlassIcon, GlassIconGroup } from "@/components/ui";
import "../styles/glass.css";

/**
 * 播放器主容器组件
 * 采用液态玻璃设计风格，固定在页面底部
 * 参考 Mineradio 的三栏布局
 */
export function PlayerContainer() {
  const { current, isPlaying } = usePlayerStore();

  return (
    <div className="fixed bottom-4 left-0 right-0 z-50 select-none">
      {/* 播放器主容器 */}
      <div className="relative mx-auto w-full max-w-5xl px-4">
        {/* 毛玻璃背景 - 胶囊形状 */}
        <div className="glass glass-shine rounded-[32px]">
          {/* 进度条 - 顶部 */}
          <div className="px-8 pt-3">
            <ProgressBar />
          </div>

          {/* 三栏控制布局 */}
          <div className="grid grid-cols-3 items-center px-6 pb-4 pt-2">
            {/* 左侧：封面 + 歌曲信息 + 操作按钮 */}
            <div className="flex items-center gap-3">
              <CoverArt cover={current?.cover} isPlaying={isPlaying} />
              {current ? (
                <TrackInfo track={current} />
              ) : (
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-muted-foreground">未播放</span>
                  <span className="text-xs text-muted-foreground">--</span>
                </div>
              )}
              <GlassIconGroup className="ml-2">
                <GlassIcon icon={Heart} size="sm" title="红心喜欢" />
                <GlassIcon icon={Plus} size="sm" title="收藏到歌单" />
              </GlassIconGroup>
            </div>

            {/* 中间：播放控制 */}
            <div className="flex justify-center">
              <PlaybackControls />
            </div>

            {/* 右侧：功能按钮 */}
            <GlassIconGroup className="justify-end">
              <GlassIcon icon={Music} size="sm" title="歌词" />
              <GlassIcon icon={ListMusic} size="sm" title="播放队列" />
              <VolumeControl />
              <GlassIcon icon={Maximize} size="sm" title="全屏" />
            </GlassIconGroup>
          </div>
        </div>
      </div>
    </div>
  );
}