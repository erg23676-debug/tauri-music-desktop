"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  page: number;
  hasMore: boolean;
  loading?: boolean;
  onPrev: () => void;
  onNext: () => void;
}

/** 简单上一页 / 下一页翻页控件 */
export function Pagination({
  page,
  hasMore,
  loading = false,
  onPrev,
  onNext,
}: PaginationProps) {
  return (
    <div className="mt-4 flex items-center justify-center gap-4">
      <button
        type="button"
        onClick={onPrev}
        disabled={page <= 1 || loading}
        className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted disabled:opacity-50"
      >
        <ChevronLeft className="h-4 w-4" />
        上一页
      </button>
      <span className="text-sm text-muted-foreground">第 {page} 页</span>
      <button
        type="button"
        onClick={onNext}
        disabled={!hasMore || loading}
        className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted disabled:opacity-50"
      >
        下一页
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}