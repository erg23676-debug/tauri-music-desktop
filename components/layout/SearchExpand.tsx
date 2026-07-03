"use client";

import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { LiquidGlass } from "@/components/ui";

interface SearchExpandProps {
  keyword: string;
  setKeyword: (v: string) => void;
  onSearch: () => void;
  onClose: () => void;
  /** 开始关闭：通知父组件淡入导航胶囊 */
  onStartClose: () => void;
}

/**
 * 搜索输入框：独立于导航胶囊，自带 LiquidGlass 胶囊外壳。
 * 搜索模式时展开（80px → 320px），关闭时收缩淡出（320px → 80px → opacity 0）。
 * 挂载后自动聚焦；点击外部或失焦时先收缩再关闭。
 */
export function SearchExpand({
  keyword,
  setKeyword,
  onSearch,
  onClose,
  onStartClose,
}: SearchExpandProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // 挂载后自动聚焦
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // 点击组件外部关闭
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
      triggerClose();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 关闭：直接关闭，不做收缩动画 */
  const triggerClose = () => {
    inputRef.current?.blur();
    onStartClose();
    onClose();
  };

  return (
    <div ref={containerRef} className="flex h-full items-stretch">
      <LiquidGlass
        borderRadius={999}
        className="animate-search-expand"
      >
        <div className="flex h-full items-center gap-1.5 overflow-hidden whitespace-nowrap px-3">
          <Search className="h-4 w-4 flex-none text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSearch();
              if (e.key === "Escape") triggerClose();
            }}
            onBlur={triggerClose}
            placeholder="搜索歌曲、歌手、专辑..."
            className="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setKeyword("")}
            className="flex flex-none cursor-pointer items-center p-0.5 text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </LiquidGlass>
    </div>
  );
}
