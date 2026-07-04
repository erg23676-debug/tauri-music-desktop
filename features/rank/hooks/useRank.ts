"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  getSongUrl,
  rankList,
  RANK_HOME_PREVIEW_SIZE,
  RANK_HOME_TYPES,
  type MusicProvider,
  type SearchSong,
} from "@/lib/tauri/commands";
import { notify } from "@/stores/notification";
import { useProviderStore } from "@/stores/provider";
import { usePlayerStore } from "@/stores/player";
import { useRankStore } from "@/stores/rank";
import { searchSongToTrack } from "@/features/search/types";

/**
 * 排行榜 hook（首页场景）。
 * 数据优先从 localStorage 读取；缓存为空时才请求接口，请求后写入缓存。
 * 刷新按钮清除当前音源缓存并重新拉取。
 */
export function useRank() {
  const provider = useProviderStore((s) => s.provider);
  const ranks = useRankStore((s) => s.ranks[provider as MusicProvider] ?? []);
  const loading = useRankStore((s) => s.loading);
  const setRanks = useRankStore((s) => s.setRanks);
  const setLoading = useRankStore((s) => s.setLoading);
  const clearRanks = useRankStore((s) => s.clearRanks);
  const loadFromStorage = useRankStore((s) => s.loadFromStorage);

  /** 记录已初始化过的音源，避免 StrictMode 下重复拉取 */
  const initedRef = useRef<Set<string>>(new Set());

  const fetchAll = useCallback(
    async (p: MusicProvider) => {
      setLoading(true);
      try {
        const results = await Promise.allSettled(
          RANK_HOME_TYPES.map((t) => rankList(p, t, 1, RANK_HOME_PREVIEW_SIZE)),
        );

        const ok = RANK_HOME_TYPES.map((t, i) => results[i])
          .filter(
            (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof rankList>>> =>
              r?.status === "fulfilled" && r.value.songs.length > 0,
          )
          .map((r) => r.value);

        setRanks(p, ok);
      } finally {
        setLoading(false);
      }
    },
    [setRanks, setLoading],
  );

  // 客户端挂载后从 localStorage 恢复缓存（避免 hydration 不一致）
  useEffect(() => {
    loadFromStorage("netease");
    loadFromStorage("qq");
  }, [loadFromStorage]);

  // 音源变化时：有缓存则直接用，无缓存才拉取
  useEffect(() => {
    const p = provider as MusicProvider;
    if (ranks.length > 0) {
      // 缓存命中，标记已初始化，不请求
      initedRef.current.add(p);
      return;
    }
    if (initedRef.current.has(p)) return; // 已初始化过（缓存为空但已尝试过拉取）
    initedRef.current.add(p);
    fetchAll(p);
  }, [provider, ranks.length, fetchAll]);

  /** 刷新：清除当前音源缓存 → 重新拉取 */
  const refresh = useCallback(() => {
    const p = provider as MusicProvider;
    clearRanks(p);
    initedRef.current.delete(p);
    fetchAll(p);
  }, [provider, clearRanks, fetchAll]);

  /**
   * 播放榜单中的某首歌，把整个榜单歌曲作为播放队列。
   */
  const playSong = useCallback(
    async (song: SearchSong, sectionSongs: SearchSong[]) => {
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

        const tracks = sectionSongs.map(searchSongToTrack);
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
    ranks,
    loading,
    provider,
    refresh,
    playSong,
  } as const;
}
