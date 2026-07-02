"use client";

import { ParticleBackground } from "@/features/background";
import { TitleBar } from "@/components/layout/TitleBar";
import { PlayerContainer } from "@/features/player/components";
import { useAudio } from "@/features/player/hooks";

/**
 * 应用外壳：顶栏常驻 + 内容区独立滚动 + Three.js 动态粒子背景。
 * 由薄挂载点 app/(main)/layout.tsx 渲染，故所有带顶栏的页面共用同一条顶栏，切页不重渲染。
 * 内容区包一层不滚动的 wrapper：Three.js 背景铺满其中、固定不动；main 在其上滚动。
 */
export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 初始化音频播放器
  const { audioRef } = useAudio();

  return (
    <div className="relative flex h-screen flex-col overflow-hidden">
      {/* Three.js 动态粒子背景铺满整个外壳（含顶栏区域），从窗口顶端起；顶栏与内容都叠在其上 */}
      <ParticleBackground />
      <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
        <TitleBar />
        <main className="flex-1 overflow-auto px-4 pb-16">{children}</main>
        <PlayerContainer audioRef={audioRef} />
      </div>
    </div>
  );
}
