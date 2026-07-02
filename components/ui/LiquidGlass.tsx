"use client";

import React, { useRef, useState } from "react";

interface LiquidGlassProps {
  children: React.ReactNode;
  className?: string;
  borderRadius?: number;
}

export function LiquidGlass({
  children,
  className = "",
  borderRadius = 24, // 稍微大一点的圆角更显圆润润泽
}: LiquidGlassProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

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
      onMouseEnter={() => setOpacity(1)}
      onMouseLeave={() => setOpacity(0)}
      className={`liquid-glass-wrapper ${className}`}
    >
      {/* 视觉背景层：负责模糊、高级流光，且只有这里需要 overflow: hidden 来裁剪流光边界 */}
      <div className="liquid-glass-bg-layer" style={{ borderRadius: r }}>
        <div
          className="liquid-light"
          style={{
            left: `${coords.x}px`,
            top: `${coords.y}px`,
            opacity: opacity,
          }}
        />
        <div className="liquid-glass-rim" style={{ borderRadius: r }} />
      </div>
      
      {/* 纯粹的内容层：继承尺寸，默认 overflow: visible，你的音乐组件元素溢出再也不会被裁剪 */}
      <div className="liquid-glass-content-layer">
        {children}
      </div>
    </div>
  );
}