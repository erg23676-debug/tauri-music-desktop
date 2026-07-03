"use client";

import React, { useRef, useState } from "react";

interface LiquidGlassProps {
  children: React.ReactNode;
  className?: string;
  borderRadius?: number;
}

/**
 * 玻璃胶囊：在 LiquidGlass 基础上固定 borderRadius=999 形成胶囊形，
 * 并提供内容层（flex items-center 垂直居中）。padding / gap 由 contentClassName 自定义，避免与默认值冲突。
 * stretch=true 时沿交叉轴撑满父级高度，内容层 h-full 跟随。
 */
export function GlassPill({
  children,
  className = "",
  contentClassName = "",
  stretch = false,
  active = false,
}: {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  stretch?: boolean;
  /** 激活态：触发器高亮（如下拉菜单打开时） */
  active?: boolean;
}) {
  return (
    <LiquidGlass
      borderRadius={999}
      className={`${stretch ? "self-stretch" : ""} ${
        active ? "ring-1 ring-ring/40" : ""
      } ${className}`}
    >
      <div
        className={`flex items-center ${stretch ? "h-full" : ""} ${contentClassName}`}
      >
        {children}
      </div>
    </LiquidGlass>
  );
}

export function LiquidGlass({
  children,
  className = "",
  borderRadius = 24, // 稍微大一点的圆角更显圆润润泽
}: LiquidGlassProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [hoverOpacity, setHoverOpacity] = useState(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const r = `${borderRadius}px`;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHoverOpacity(1)}
      onMouseLeave={() => setHoverOpacity(0)}
      className={`liquid-glass-wrapper ${className}`}
      style={{ borderRadius: r }}
    >
      {/* 视觉背景层：负责模糊、高级流光，且只有这里需要 overflow: hidden 来裁剪流光边界 */}
      <div className="liquid-glass-bg-layer" style={{ borderRadius: r }}>
        <div
          className="liquid-light"
          style={{
            left: `${coords.x}px`,
            top: `${coords.y}px`,
            opacity: hoverOpacity,
          }}
        />
        <div className="liquid-glass-rim" style={{ borderRadius: r }} />
      </div>
      
      {/* 纯粹的内容层：继承尺寸，默认 overflow: visible，你的音乐组件元素溢出再也不会被裁剪 */}
      <div className="liquid-glass-content-layer" style={{ borderRadius: r }}>
        {children}
      </div>
    </div>
  );
}