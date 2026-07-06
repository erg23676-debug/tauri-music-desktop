"use client";

import { ParticleBackground } from "@/features/background";
import { TitleBar, NavBar, NAV_BAR_HEIGHT } from "@/components/layout";
import { PlayerContainer } from "@/features/player/components";
import { useAudio } from "@/features/player/hooks";
import { useDesktopLyricsBroadcaster } from "@/features/desktop-lyrics/hooks";

/**
 * 应用外壳：顶栏常驻 + 内容区独立滚动 + Three.js 动态粒子背景。
 * 由薄挂载点 app/(main)/layout.tsx 渲染，故所有带顶栏的页面共用同一条顶栏，切页不重渲染。
 * 内容区包一层不滚动的 wrapper：Three.js 背景铺满其中、固定不动；main 在其上滚动。
 * NavBar 以 absolute 悬浮在内容区上方（不占垂直空间），main 用 padding-top 让出导航高度。
 */
export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 初始化音频播放器
  const { audioRef } = useAudio();
  // 桌面歌词广播器：把切歌 / 播放状态 / 时间基准推送给独立歌词窗口
  useDesktopLyricsBroadcaster();

  return (
    <div className="relative flex h-screen flex-col overflow-hidden">
      {/* Three.js 动态粒子背景铺满整个外壳（含顶栏区域），从窗口顶端起；顶栏与内容都叠在其上 */}
      <ParticleBackground />
      <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
        <TitleBar />
        {/* 内容区：相对定位，供 NavBar absolute 悬浮其上；独立滚动 */}
        <div className="relative flex-1 overflow-hidden">
          <NavBar />
          <main
            className="h-full overflow-auto px-4 pb-26"
            style={{ paddingTop: NAV_BAR_HEIGHT }}
          >
            {children}
          </main>
        </div>
        <PlayerContainer audioRef={audioRef} />
      </div>
    </div>
  );
}
