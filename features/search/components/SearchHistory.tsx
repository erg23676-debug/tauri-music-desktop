"use client";

import { Trash2, History } from "lucide-react";
import { useSearchStore } from "../store";
import { providerLabel } from "../types";

/**
 * 搜索历史区：展示 store.history 中的最近搜索，点击复用关键词。
 * 仅在存在历史、且尚未发起当前关键词的搜索时显示更友好——这里默认始终显示。
 */
interface SearchHistoryProps {
  onPick: (kw: string, provider: "qq" | "netease") => void;
}

export function SearchHistory({ onPick }: SearchHistoryProps) {
  const history = useSearchStore((s) => s.history);
  const clearHistory = useSearchStore((s) => s.clearHistory);

  if (history.length === 0) return null;

  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <History className="h-4 w-4" />
          最近搜索
        </div>
        <button
          type="button"
          onClick={clearHistory}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <Trash2 className="h-3 w-3" />
          清空
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {history.map((h, i) => (
          <button
            key={`${h.keyword}-${h.provider}-${i}`}
            type="button"
            onClick={() => onPick(h.keyword, h.provider)}
            className="rounded-full border bg-background/50 px-3 py-1 text-xs text-foreground transition-colors hover:bg-muted"
          >
            <span>{h.keyword}</span>
            <span className="ml-1.5 text-muted-foreground">
              · {providerLabel(h.provider)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}