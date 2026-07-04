"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { useProviderStore } from "@/stores/provider";
import {
  Pagination,
  SearchBar,
  SearchHistory,
  SearchResults,
  useSearch,
  useSearchStore,
} from "@/features/search";

/**
 * /search 页面：NavBar 顶部 SearchExpand 跳转的目标。
 * 与 home 页共用 features/search 的组件与 useSearch 编排逻辑，保证行为一致。
 *
 * useSearchParams 必须包裹在 <Suspense> 之下，否则静态导出（output: export）阶段会报错。
 */
export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">加载中...</div>}>
      <SearchPageContent />
    </Suspense>
  );
}

function SearchPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = searchParams.get("q") ?? "";

  const { keyword, setKeyword, search, page, isSearching, playSong, provider } =
    useSearch();
  const setProvider = useProviderStore((s) => s.setProvider);
  const results = useSearchStore((s) => s.results);
  const hasMore = useSearchStore((s) => s.hasMore);
  const hasSearched = useSearchStore((s) => s.hasSearched);

  // 从 URL ?q=xxx 进入时立即填充并搜索
  useEffect(() => {
    if (!q) return;
    setKeyword(q);
    search(1, q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const pickHistory = (kw: string, p: "qq" | "netease") => {
    setProvider(p);
    setKeyword(kw);
    search(1, kw);
    router.replace(`/search?q=${encodeURIComponent(kw)}`);
  };

  return (
    <div className="p-6">
      <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
        <Search className="h-5 w-5" />
        搜索
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        当前音源：{provider === "qq" ? "QQ音乐" : "网易云"}
      </p>

      <div className="mt-6">
        <SearchBar
          keyword={keyword}
          onKeywordChange={setKeyword}
          onSubmit={(kw) => {
            const q = (kw ?? keyword).trim();
            search(1, q);
            router.replace(`/search?q=${encodeURIComponent(q)}`);
          }}
          loading={isSearching}
          autoFocus
        />
      </div>

      <SearchHistory onPick={pickHistory} />

      {/* 状态展示 */}
      {isSearching && results.length === 0 && (
        <div className="mt-8 text-center text-sm text-muted-foreground">
          搜索中...
        </div>
      )}

      {hasSearched && !isSearching && results.length === 0 && (
        <div className="mt-8 text-center text-sm text-muted-foreground">
          未找到相关歌曲
        </div>
      )}

      {results.length > 0 && (
        <div className="mt-6">
          <p className="text-sm text-muted-foreground">
            找到 {results.length} 首歌曲
          </p>
          <SearchResults
            results={results}
            onPlay={(s) => playSong(s, results)}
          />
          <Pagination
            page={page}
            hasMore={hasMore}
            loading={isSearching}
            onPrev={() => search(page - 1)}
            onNext={() => search(page + 1)}
          />
        </div>
      )}
    </div>
  );
}