"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Play, Clock, ChevronLeft, ChevronRight } from "lucide-react";
import { usePlayerStore } from "@/stores/player";
import { useProviderStore } from "@/stores/provider";
import { type SearchSong, searchSongs, getSongUrl } from "@/lib/tauri/commands";
import { getCoverUrl } from "@/config/env";
import { notify } from "@/stores/notification";

/** 格式化时长 */
function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}:${remaining.toString().padStart(2, "0")}`;
}

/**
 * 首页 /home（带顶栏，位于 (main) 分组内）。
 * 提供歌曲搜索与播放。账号登录/退出已迁至 /settings 页面。
 */
export default function HomePage() {
  const { play, setQueue } = usePlayerStore();
  const provider = useProviderStore((s) => s.provider);

  const [keyword, setKeyword] = useState("");
  const [searchResults, setSearchResults] = useState<SearchSong[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const pageSize = 20;

  /** 搜索歌曲（按当前选中的音源 provider 请求对应平台） */
  const handleSearch = async (targetPage = 1) => {
    if (!keyword.trim()) return;

    setIsSearching(true);
    try {
      const results = await searchSongs(
        keyword.trim(),
        targetPage,
        pageSize,
        provider,
      );
      setSearchResults(results);
      setPage(targetPage);
      setHasMore(results.length >= pageSize);
    } catch (error) {
      console.error("搜索失败:", error);
      notify.error(`搜索失败: ${error}`);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  // 切换音源后，若已有搜索关键词，自动重新搜索第一页
  useEffect(() => {
    if (!keyword.trim()) return;
    handleSearch(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider]);

  /** 播放歌曲 */
  const handlePlay = async (song: SearchSong) => {
    try {
      // 先获取播放链接
      const url = await getSongUrl(song.provider, song.platform_id);
      
      // 将搜索结果转换为 Track 格式并添加到队列
      const tracks = searchResults.map((s) => ({
        id: s.id,
        title: s.name,
        artist: s.artist,
        url: "", // URL 会在播放时获取
        duration: s.duration,
        cover: s.cover,
        provider: s.provider,
        platformId: s.platform_id,
      }));
      
      // 设置队列
      setQueue(tracks);
      
      // 播放当前歌曲
      play({
        id: song.id,
        title: song.name,
        artist: song.artist,
        url,
        duration: song.duration,
        cover: song.cover,
        provider: song.provider,
        platformId: song.platform_id,
      });
    } catch (error) {
      console.error("获取播放链接失败:", error);
      notify.error("获取播放链接失败，可能需要登录或版权限制");
    }
  };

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
        <div className="mt-4 flex items-center gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch(1)}
              placeholder="搜索歌曲、歌手、专辑..."
              className="w-full rounded-lg border bg-background/50 py-2 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <button
            type="button"
            onClick={() => handleSearch(1)}
            disabled={isSearching || !keyword.trim()}
            className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {isSearching ? "搜索中..." : "搜索"}
          </button>
        </div>

        {/* 搜索结果 */}
        {searchResults.length > 0 && (
          <div className="mt-6">
            <p className="text-sm text-muted-foreground">
              找到 {searchResults.length} 首歌曲
            </p>
            <div className="mt-3 max-h-[400px] overflow-y-auto rounded-lg border">
              {searchResults.map((song) => (
                <div
                  key={song.id}
                  className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0 hover:bg-muted/50 transition-colors"
                >
                  {/* 封面 */}
                  <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-md bg-muted">
                    {song.cover ? (
                      <img
                        src={getCoverUrl(song.cover)}
                        alt={song.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Play className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  {/* 歌曲信息 */}
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {song.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {song.artist} · {song.album}
                    </p>
                  </div>

                  {/* 平台标识 */}
                  <span
                    className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs ${
                      song.provider === "qq"
                        ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                        : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                    }`}
                  >
                    {song.provider === "qq" ? "QQ音乐" : "网易云"}
                  </span>

                  {/* 时长 */}
                  <span className="flex-shrink-0 flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {formatDuration(song.duration)}
                  </span>

                  {/* 播放按钮 */}
                  <button
                    type="button"
                    onClick={() => handlePlay(song)}
                    className="flex-shrink-0 rounded-full p-2 text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                  >
                    <Play className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 翻页控件 */}
        {searchResults.length > 0 && (
          <div className="mt-4 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => handleSearch(page - 1)}
              disabled={page <= 1 || isSearching}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" />
              上一页
            </button>
            <span className="text-sm text-muted-foreground">第 {page} 页</span>
            <button
              type="button"
              onClick={() => handleSearch(page + 1)}
              disabled={!hasMore || isSearching}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              下一页
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 无结果提示 */}
        {!isSearching && keyword && searchResults.length === 0 && (
          <div className="mt-6 text-center text-sm text-muted-foreground">
            未找到相关歌曲
          </div>
        )}
      </div>

      {/* Three.js 动态粒子背景已替换渐变背景 */}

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
