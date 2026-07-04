"use client";

import { useCallback, useEffect } from "react";
import {
  getSongUrl,
  searchSongs,
  type MusicProvider,
  type SearchSong,
} from "@/lib/tauri/commands";
import { notify } from "@/stores/notification";
import { useProviderStore } from "@/stores/provider";
import { useSearchStore } from "../store";
import { searchSongToTrack } from "../types";
import { usePlayerStore } from "@/stores/player";
import { useSearchSuggestions } from "./useSearchSuggestions";

/**
 * 搜索编排 hook：串起 keyword -> 联想、provider 变化 -> 重搜首页、分页。
 * 暴露 search()、playSong() 等动作，由组件直接调用。
 */
export function useSearch() {
  const provider = useProviderStore((s) => s.provider);
  const {
    keyword,
    page,
    pageSize,
    setKeyword,
    setPage,
    setResults,
    setIsSearching,
    isSearching,
    pushHistory,
    clearResults,
    hasSearched,
  } = useSearchStore();

  // 联想由独立 hook 编排，可与 NavBar 共享同一份 store.suggestions
  useSearchSuggestions();

  /** 执行搜索（targetPage 默认 1） */
  const search = useCallback(
    async (targetPage = 1, overrideKeyword?: string) => {
      const kw = (overrideKeyword ?? keyword).trim();
      if (!kw) return;
      setIsSearching(true);
      try {
        const results = await searchSongs(kw, targetPage, pageSize, provider);
        setResults(results, targetPage);
        pushHistory(kw, provider);
      } catch (error) {
        console.error("搜索失败:", error);
        notify.error(`搜索失败: ${error}`);
        clearResults();
      } finally {
        setIsSearching(false);
      }
    },
    [
      keyword,
      pageSize,
      provider,
      setIsSearching,
      setResults,
      pushHistory,
      clearResults,
    ],
  );

  // 音源切换：若已有关键词，自动重搜首页
  useEffect(() => {
    if (!keyword.trim()) return;
    search(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider]);

  /** 播放搜索结果中的某首 */
  const playSong = useCallback(
    async (song: SearchSong, allSongs: SearchSong[]) => {
      try {
        const songUrlResult = await getSongUrl(song.provider, song.platform_id);
        if (!songUrlResult.success || !songUrlResult.url) {
          const msg = songUrlResult.restriction?.message ?? "无法获取播放链接";
          const category = songUrlResult.restriction?.category ?? "";
          if (category === "login_required") {
            notify.warning(msg);
          } else if (
            category === "vip_required" ||
            category === "paid_required"
          ) {
            notify.warning(msg);
          } else {
            notify.error(msg);
          }
          return;
        }

        const tracks = allSongs.map(searchSongToTrack);
        usePlayerStore.getState().setQueue(tracks);
        usePlayerStore.getState().play({
          id: song.id,
          title: song.name,
          artist: song.artist,
          url: songUrlResult.url,
          duration: song.duration,
          cover: song.cover,
          provider: song.provider,
          platformId: song.platform_id,
        });
      } catch (error) {
        console.error("获取播放链接失败:", error);
        notify.error(`获取播放链接失败: ${error}`);
      }
    },
    [],
  );

  return {
    keyword,
    page,
    pageSize,
    isSearching,
    hasSearched,
    setKeyword,
    setPage,
    search,
    playSong,
    provider,
  } as const;
}