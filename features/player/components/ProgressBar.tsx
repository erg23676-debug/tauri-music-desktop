"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { usePlayerStore } from "@/stores/player";

/**
 * 进度条组件
 * 显示当前播放进度，支持点击跳转和拖拽控制
 */
export function ProgressBar() {
  const { current, progress, buffered, currentTime, duration, seekTo } =
    usePlayerStore();
  const [isDragging, setIsDragging] = useState(false);
  const [dragProgress, setDragProgress] = useState(0);
  const progressRef = useRef<HTMLDivElement>(null);
  const dragProgressRef = useRef(0);

  const hasTrack = !!current;

  // 格式化时间
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // 计算进度百分比
  const calculateProgress = useCallback((clientX: number) => {
    if (!progressRef.current) return 0;
    const rect = progressRef.current.getBoundingClientRect();
    const dragX = clientX - rect.left;
    return Math.max(0, Math.min(100, (dragX / rect.width) * 100));
  }, []);

  // 处理进度条点击
  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!hasTrack) return;
    const newProgress = calculateProgress(e.clientX);
    seekTo(newProgress);
  };

  // 处理拖拽开始
  const handleDragStart = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!hasTrack) return;
    const newProgress = calculateProgress(e.clientX);
    setDragProgress(newProgress);
    dragProgressRef.current = newProgress;
    setIsDragging(true);
  };

  // 添加全局鼠标事件监听
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const newProgress = calculateProgress(e.clientX);
      setDragProgress(newProgress);
      dragProgressRef.current = newProgress;
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      seekTo(dragProgressRef.current);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, calculateProgress, seekTo]);

  return (
    <div className="flex items-center select-none">
      {/* 当前时间 - 左侧 */}
      <span className="mr-3 text-[10px] text-muted-foreground">
        {formatTime(currentTime)}
      </span>

      {/* 进度条容器 */}
      <div
        ref={progressRef}
        className={`glass-progress flex-1 select-none ${hasTrack ? "cursor-pointer group" : "cursor-not-allowed opacity-50"}`}
        onClick={handleProgressClick}
        onMouseDown={handleDragStart}
      >
        {/* 缓冲进度 */}
        <div
          className="glass-progress-buffer"
          style={{ width: `${buffered}%` }}
        />

        {/* 播放进度 */}
        <div
          className="glass-progress-bar"
          style={{
            width: `${isDragging ? dragProgress : progress}%`,
            transition: isDragging ? "none" : undefined,
          }}
        />

        {/* 拖拽手柄 - 垂直居中 */}
        {isDragging && (
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full bg-primary shadow-md"
            style={{
              left: `${dragProgress}%`,
            }}
          />
        )}
      </div>

      {/* 总时长 - 右侧 */}
      <span className="ml-3 text-[10px] text-muted-foreground">
        {formatTime(duration)}
      </span>
    </div>
  );
}