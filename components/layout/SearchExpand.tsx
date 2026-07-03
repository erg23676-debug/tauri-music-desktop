"use client";

import { useRef } from "react";
import { Search, X } from "lucide-react";
import { LiquidGlass } from "@/components/ui";

interface SearchExpandProps {
  keyword: string;
  setKeyword: (v: string) => void;
  onSearch: () => void;
  onClose: () => void;
}

/**
 * 导航栏展开式搜索框：从搜索项宽度展开为完整搜索输入框。
 * 用 LiquidGlass 胶囊包裹，与导航胶囊视觉一致。
 * 展开动画通过 animate-search-expand 实现（从 80px → 380px）。
 * 后续会在输入框下方增加联想列表，因此独立成组件。
 */
export function SearchExpand({
  keyword,
  setKeyword,
  onSearch,
  onClose,
}: SearchExpandProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  /** 关闭：先失焦再触发关闭，避免动画跳变 */
  const handleClose = () => {
    inputRef.current?.blur();
    onClose();
  };

  return (
    <LiquidGlass borderRadius={999}>
      <div className="flex h-full items-center gap-1.5 px-3 animate-search-expand">
        <Search className="h-4 w-4 flex-none text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onSearch();
            if (e.key === "Escape") handleClose();
          }}
          onBlur={handleClose}
          placeholder="搜索歌曲、歌手、专辑..."
          className="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClose}
          className="flex flex-none cursor-pointer items-center rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </LiquidGlass>
  );
}
