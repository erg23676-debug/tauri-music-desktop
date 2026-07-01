"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Play, Clock, LogOut, ChevronLeft, ChevronRight } from "lucide-react";
import { useBackgroundStore } from "@/stores/background";
import { useUserStore } from "@/stores/user";
import { usePlayerStore } from "@/stores/player";
import { type MusicProvider, type SearchSong, searchSongs, getSongUrl } from "@/lib/tauri/commands";
import { openLoginWindow } from "@/lib/tauri/login-window";
import { getCoverUrl } from "@/config/env";
import { notify } from "@/stores/notification";

/** 登录配置 */
const LOGIN_CONFIGS: Record<
  MusicProvider,
  { name: string; color: string; icon: string }
> = {
  netease: {
    name: "网易云音乐",
    color: "#e11d48",
    icon: "🎵",
  },
  qq: {
    name: "QQ 音乐",
    color: "#1db954",
    icon: "🎶",
  },
};

/** 格式化时长 */
function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}:${remaining.toString().padStart(2, "0")}`;
}

/**
 * 首页 /home（带顶栏，位于 (main) 分组内）。
 * 提供网易云音乐和QQ音乐的登录入口，以及搜索功能。
 */
export default function HomePage() {
  const { setGradientColor, resetGradient } = useBackgroundStore();
  const { userInfos, isLoggingIn, fetchAllUserInfos, logoutProvider } = useUserStore();
  const { play, setQueue } = usePlayerStore();

  const [keyword, setKeyword] = useState("");
  const [searchResults, setSearchResults] = useState<SearchSong[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const pageSize = 20;

  const colors = ["#1db954", "#e11d48", "#2563eb", "#ea580c"];

  // 检查登录状态并获取用户信息（只调用一次后端接口）
  useEffect(() => {
    fetchAllUserInfos();
  }, [fetchAllUserInfos]);

  /** 打开登录窗口 */
  const handleLogin = async (provider: MusicProvider) => {
    useUserStore.setState((state) => ({
      isLoggingIn: { ...state.isLoggingIn, [provider]: true },
    }));

    try {
      await openLoginWindow(provider);
      // 登录成功，清除缓存并重新获取用户信息
      useUserStore.getState().clearAllUserInfo();
      await fetchAllUserInfos();
    } catch (error) {
      const errorMsg = String(error);
      if (!errorMsg.includes("超时")) {
        console.error("登录失败:", error);
      }
    } finally {
      useUserStore.setState((state) => ({
        isLoggingIn: { ...state.isLoggingIn, [provider]: false },
      }));
    }
  };

  /** 搜索歌曲 */
  const handleSearch = async (targetPage = 1) => {
    if (!keyword.trim()) return;

    setIsSearching(true);
    try {
      const results = await searchSongs(keyword.trim(), targetPage, pageSize);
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
      <p className="mt-1 text-sm text-muted-foreground">选择音源登录以使用完整功能</p>

      {/* 登录按钮区域 */}
      <div className="mt-6 flex items-center gap-4">
        {(Object.entries(LOGIN_CONFIGS) as [MusicProvider, typeof LOGIN_CONFIGS.netease][]).map(
          ([provider, config]) => {
            const userInfo = userInfos[provider];
            const isLoggedIn = !!userInfo;

            return (
              <div key={provider} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleLogin(provider)}
                  disabled={isLoggingIn[provider]}
                  className="flex items-center gap-3 rounded-lg px-6 py-4 text-white shadow-md transition-all hover:scale-105 hover:shadow-lg disabled:opacity-70 disabled:hover:scale-100"
                  style={{ backgroundColor: config.color }}
                >
                  {isLoggedIn && userInfo.avatar ? (
                    <img
                      src={userInfo.avatar}
                      alt={userInfo.nickname}
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl">{config.icon}</span>
                  )}
                  <div className="text-left">
                    <div className="font-medium">
                      {isLoggedIn ? userInfo.nickname : config.name}
                    </div>
                    <div className="text-xs opacity-80">
                      {isLoggingIn[provider]
                        ? "登录中..."
                        : isLoggedIn
                          ? userInfo.vip_label
                          : "点击登录"}
                    </div>
                  </div>
                </button>
                {isLoggedIn && (
                  <button
                    type="button"
                    onClick={() => logoutProvider(provider)}
                    className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                    title="退出登录"
                  >
                    <LogOut className="h-5 w-5" />
                  </button>
                )}
              </div>
            );
          },
        )}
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

      {/* 原有的渐变背景演示 */}
      <div className="mt-8 border-t pt-6">
        <p className="text-sm text-muted-foreground">渐变背景演示</p>
        <div className="mt-4 flex items-center gap-2">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setGradientColor(c)}
              style={{ backgroundColor: c }}
              className="h-8 w-8 rounded-full ring-offset-2 hover:ring-2 hover:ring-ring"
            />
          ))}
          <button
            type="button"
            onClick={resetGradient}
            className="ml-2 rounded-md px-3 py-1.5 text-sm text-foreground hover:bg-muted"
          >
            清除
          </button>
        </div>
      </div>

      <div className="mt-6">
        <Link
          href="/theme"
          className="inline-block text-sm text-primary hover:underline"
        >
          前往主题设置 →
        </Link>
      </div>
    </div>
  );
}
