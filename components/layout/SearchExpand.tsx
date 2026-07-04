"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X, Loader2, History, Trash2 } from "lucide-react";
import { LiquidGlass } from "@/components/ui";
import { useProviderStore } from "@/stores/provider";
import {
  useSearchStore,
  useSearchSuggestions,
  providerLabel,
} from "@/features/search";
import type { MusicProvider } from "@/lib/tauri/commands";

/** 平台主题色徽章样式（联想词右侧标签） */
const providerBadgeClass: Record<MusicProvider, string> = {
  qq: "bg-[#31C27C]/15 text-[#31C27C]",
  netease: "bg-[#C20C0C]/15 text-[#C20C0C]",
};

interface SearchExpandProps {
  keyword: string;
  setKeyword: (v: string) => void;
  /**
   * 提交搜索。传入 kw 时直接使用该值（绕过闭包旧值）；
   * 不传时用当前输入框的 keyword。
   */
  onSearch: (kw?: string) => void;
  onClose: () => void;
  /** 开始关闭：通知父组件淡入导航胶囊 */
  onStartClose: () => void;
}

/**
 * 顶栏展开式搜索输入框。
 * 搜索模式时展开（80px → 320px），关闭时收缩淡出。
 * 挂载后自动聚焦；点击外部或失焦时先收缩再关闭。
 *
 * 下拉面板（液态玻璃）在 input 获焦时自动展开，分两段：
 *   1) 最近搜索（store.history）置于顶部，点击即复用关键词并切到当时音源
 *   2) 联想词（store.suggestions）置于下方，点击即触发搜索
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
  const [showPanel, setShowPanel] = useState(true);
  const [highlightIndex, setHighlightIndex] = useState(-1);

  // 联想词拉取
  useSearchSuggestions();
  const suggestions = useSearchStore((s) => s.suggestions);
  const isLoadingSuggestions = useSearchStore(
    (s) => s.isLoadingSuggestions,
  );
  const history = useSearchStore((s) => s.history);
  const clearHistory = useSearchStore((s) => s.clearHistory);
  const removeHistory = useSearchStore((s) => s.removeHistory);

  const setProvider = useProviderStore((s) => s.setProvider);
  const currentProvider = useProviderStore((s) => s.provider);

  // 挂载后自动聚焦
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const triggerClose = () => {
    inputRef.current?.blur();
    setShowPanel(false);
    onStartClose();
    onClose();
  };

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

  /** 选中某关键词：填入 → 触发搜索 → 关闭面板 */
  const pickKeyword = (kw: string) => {
    setKeyword(kw);
    setShowPanel(false);
    setHighlightIndex(-1);
    onSearch(kw);
  };

  /** 选中历史项：同时切换到当时的音源 */
  const pickHistory = (kw: string, p: "qq" | "netease") => {
    if (p !== currentProvider) setProvider(p);
    pickKeyword(kw);
  };

  // 可被键盘高亮的项（仅联想参与键盘导航；历史用鼠标点击）
  const flatSuggestions = suggestions;
  const hasKeyword = keyword.trim().length > 0;
  const showHistory = history.length > 0;
  const showSuggestions = hasKeyword;
  const panelVisible =
    showPanel && (showHistory || showSuggestions);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      pickKeyword(keyword);
      return;
    }
    if (e.key === "Escape") {
      triggerClose();
      return;
    }
    if (!panelVisible) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(i + 1, flatSuggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Tab" && highlightIndex >= 0) {
      e.preventDefault();
      pickKeyword(flatSuggestions[highlightIndex]?.keyword ?? "");
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative flex h-full items-stretch"
    >
      <LiquidGlass borderRadius={999} className="animate-search-expand">
        <div className="flex h-full items-center gap-1.5 whitespace-nowrap px-3">
          <Search className="h-4 w-4 flex-none text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setShowPanel(true);
              setHighlightIndex(-1);
            }}
            onFocus={() => setShowPanel(true)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              // 失焦时不立即关闭，由外部 pointerdown 判定；
              // 这里仅收起面板以避免点击下拉项时 input 已 blur 导致样式不一致
            }}
            placeholder="搜索歌曲、歌手、专辑..."
            className="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setKeyword("");
              setHighlightIndex(-1);
            }}
            className="flex flex-none cursor-pointer items-center justify-center p-0.5 text-muted-foreground transition-colors hover:text-foreground"
            aria-label="清空"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </LiquidGlass>

      {/* 下拉面板：历史在上 + 联想在下 */}
      {panelVisible && (
        <div className="animate-search-panel absolute left-1/2 top-full z-30 mt-1 w-[420px]">
          <div className="max-h-80 overflow-y-auto rounded-2xl border border-border/60 bg-card/80 p-1.5 shadow-lg backdrop-blur-xl">
            {/* 最近搜索 */}
            {showHistory && (
              <div className="mb-1">
                <div className="mb-1 flex items-center justify-between px-2 pt-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <History className="h-3 w-3" />
                    最近搜索
                  </div>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={clearHistory}
                    className="flex cursor-pointer items-center gap-1 text-[11px] leading-none text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <Trash2 className="h-3 w-3 shrink-0" />
                    <span className="leading-none">清空</span>
                  </button>
                </div>
                {/* 最多展示 3 行，超出裁剪并以渐变遮罩示意省略 */}
                <div className="relative max-h-[4.75rem] overflow-hidden px-1 pb-1">
                  <div className="flex flex-wrap gap-1.5">
                    {history.map((h, i) => (
                      <div
                        key={`${h.keyword}-${h.provider}-${i}`}
                        className="group relative inline-flex items-center"
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => pickHistory(h.keyword, h.provider)}
                          className="cursor-pointer rounded-full bg-muted/60 px-2.5 py-1 text-xs leading-none text-foreground transition-colors hover:bg-muted"
                        >
                          <span>{h.keyword}</span>
                          <span className="ml-1.5 text-muted-foreground">
                            · {providerLabel(h.provider)}
                          </span>
                        </button>
                        {/* hover 时悬浮在右侧的删除按钮（不占位） */}
                        <button
                          type="button"
                          aria-label="删除"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeHistory(h.keyword, h.provider);
                          }}
                          className="absolute right-0.5 top-0.5 z-10 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-card text-muted-foreground opacity-0 shadow-sm ring-1 ring-border/60 transition-all hover:bg-destructive hover:text-destructive-foreground group-hover:opacity-100"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  {/* 底部渐变遮罩：超过 3 行时视觉上暗示被截断 */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-card/80 to-transparent" />
                </div>
              </div>
            )}

            {/* 联想词 */}
            {showSuggestions && (
              <div className="border-t border-border/40 pt-1">
                {isLoadingSuggestions && suggestions.length === 0 && (
                  <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    加载中...
                  </div>
                )}
                {!isLoadingSuggestions && suggestions.length === 0 && (
                  <div className="px-3 py-2 text-xs text-muted-foreground">
                    无联想词
                  </div>
                )}
                {suggestions.map((s, i) => (
                  <button
                    key={`${s.kind}-${s.keyword}-${i}`}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlightIndex(i)}
                    onMouseLeave={() => setHighlightIndex(-1)}
                    onClick={() => pickKeyword(s.keyword)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm leading-none transition-colors ${
                      i === highlightIndex
                        ? "bg-muted"
                        : "hover:bg-muted/50"
                    }`}
                  >
                    <span className="truncate text-foreground">
                      {s.keyword}
                    </span>
                   <span
                      className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] tracking-wide ${providerBadgeClass[s.provider as MusicProvider] ?? ""}`}
                   >
                      {providerLabel(s.provider)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
)}
    </div>
  );
}
