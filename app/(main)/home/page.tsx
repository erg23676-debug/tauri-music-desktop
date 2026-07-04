"use client";

import Link from "next/link";
import {
  Pagination,
  SearchBar,
  SearchResults,
  useSearch,
  useSearchStore,
} from "@/features/search";

/**
 * 首页 /home（带顶栏，位于 (main) 分组内）。
 * 提供歌曲搜索与播放。账号登录/退出已迁至 /settings 页面。
 *
 * 搜索交互现已复用 features/search 模块：状态由 useSearchStore + useSearch 编排，
 * 联想下拉、结果列表、翻页均来自共享组件，与 /search 页面行为一致。
 */
export default function HomePage() {
  const { keyword, setKeyword, search, page, isSearching, playSong } =
    useSearch();
  const results = useSearchStore((s) => s.results);
  const hasMore = useSearchStore((s) => s.hasMore);
  const hasSearched = useSearchStore((s) => s.hasSearched);

  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold text-foreground">Home</h1>
      <p className="mt-1 text-sm text-muted-foreground">搜索并播放歌曲</p>

      {/* 账号入口 */}
      <div className="mt-4">
        <Link
          href="/settings"
          className="inline-block text-sm text-primary hover:underline"
        >
          账号管理 →
        </Link>
      </div>

      {/* 搜索区域 */}
      <div className="mt-8 border-t pt-6">
        <h2 className="text-lg font-medium text-foreground">搜索歌曲</h2>
        <div className="mt-4">
          <SearchBar
            keyword={keyword}
            onKeywordChange={setKeyword}
            onSubmit={() => search(1)}
            loading={isSearching}
          />
        </div>

        {/* 状态展示 */}
        {isSearching && results.length === 0 && (
          <div className="mt-6 text-center text-sm text-muted-foreground">
            搜索中...
          </div>
        )}

        {hasSearched && !isSearching && results.length === 0 && (
          <div className="mt-6 text-center text-sm text-muted-foreground">
            未找到相关歌曲
          </div>
        )}

        {/* 搜索结果 */}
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

      <div className="mt-6">
        <Link
          href="/settings"
          className="inline-block text-sm text-primary hover:underline"
        >
          前往设置 →
        </Link>
      </div>
    </div>
  );
}