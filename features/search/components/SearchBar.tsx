"use client";

import { Search, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchStore } from "../store";
import { providerLabel } from "../types";

interface SearchBarProps {
  keyword: string;
  onKeywordChange: (kw: string) => void;
  /**
   * 提交搜索。传入 kw 时直接使用该值（绕过闭包旧值）；
   * 不传时用当前输入框的 keyword。
   */
  onSubmit: (kw?: string) => void;
  loading?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
}

/**
 * 顶部搜索条：输入、回车或点击按钮提交搜索；
 * 输入时显示联想下拉（取自 store.suggestions），点击联想项即触发该关键词搜索。
 */
export function SearchBar({
  keyword,
  onKeywordChange,
  onSubmit,
  loading = false,
  autoFocus = false,
  placeholder = "搜索歌曲、歌手、专辑...",
}: SearchBarProps) {
  const suggestions = useSearchStore((s) => s.suggestions);
  const isLoadingSuggestions = useSearchStore(
    (s) => s.isLoadingSuggestions,
  );
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  // 点击外部隐藏联想下拉
  useEffect(() => {
    function onPointer(e: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, []);

  const visible = showSuggestions && keyword.trim().length > 0;

  const pickSuggestion = (kw: string) => {
    onKeywordChange(kw);
    setShowSuggestions(false);
    setHighlightIndex(-1);
    onSubmit(kw);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      onSubmit();
      setShowSuggestions(false);
      return;
    }
    if (!visible) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
      setHighlightIndex(-1);
    } else if (e.key === "Tab" && highlightIndex >= 0) {
      e.preventDefault();
      pickSuggestion(suggestions[highlightIndex]?.keyword ?? "");
    }
  };

  return (
    <div className="relative flex w-full max-w-md items-center gap-2" ref={containerRef}>
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={keyword}
          onChange={(e) => {
            onKeywordChange(e.target.value);
            setShowSuggestions(true);
            setHighlightIndex(-1);
          }}
          onFocus={() => setShowSuggestions(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className="w-full rounded-lg border bg-background/50 py-2 pl-10 pr-8 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        {keyword && (
          <button
            type="button"
            onClick={() => {
              onKeywordChange("");
              setShowSuggestions(false);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            aria-label="清空"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {/* 联想下拉 */}
        {visible && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-background/95 shadow-lg backdrop-blur">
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
                onMouseEnter={() => setHighlightIndex(i)}
                onClick={() => pickSuggestion(s.keyword)}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                  i === highlightIndex
                    ? "bg-muted"
                    : "hover:bg-muted/50"
                }`}
              >
                <span className="truncate text-foreground">{s.keyword}</span>
                <span className="flex-shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {s.kind} · {providerLabel(s.provider)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onSubmit()}
        disabled={loading || !keyword.trim()}
        className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
      >
        {loading ? "搜索中..." : "搜索"}
      </button>
    </div>
  );
}