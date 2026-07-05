"use client";

import { useCallback, useEffect, useState } from "react";
import { useRankStore } from "@/stores/rank";
import {
  getSongUrl,
  rankList,
  recommendSection,
  type MusicProvider,
  type RankType,
  type SectionCategory,
  type SectionDetail,
  type SearchSong,
} from "@/lib/tauri/commands";
import { notify } from "@/stores/notification";
import { useProviderStore } from "@/stores/provider";
import { usePlayerStore } from "@/stores/player";
import { searchSongToTrack } from "@/features/search/types";


interface UseSectionDetailArgs {
  category: SectionCategory;
  id: string;
}

/**
 * 板块详情 hook：按 category 派发到不同后端接口，统一归一化为 SectionDetail。
 *
 * - category === "rank"    → 从 localStorage 缓存读取完整排行榜数据（不支持翻页）
 * - category === "section" → 走 recommendSection（全量，不支持翻页）
 *
 * 排行榜数据在首页获取时已存入 localStorage，详情页直接读取缓存。
 */
export function useSectionDetail({ category, id }: UseSectionDetailArgs) {
  const provider = useProviderStore((s) => s.provider);
  const [detail, setDetail] = useState<SectionDetail | null>(null);
  const rankCache = useRankStore((s) => s.ranks[provider as MusicProvider] ?? []);
  const loadFromStorage = useRankStore((s) => s.loadFromStorage);
  const [loading, setLoading] = useState(false);
  
  

  const fetchDetail = useCallback(
    async (p: MusicProvider, fetchPage: number) => {
      setLoading(true);
      try {
        if (category === "rank") {
          // 排行榜：优先从 localStorage 缓存读取完整数据
          const cachedRank = rankCache.find((r) => r.rank_type === id);
          if (cachedRank) {
            setDetail({
              category,
              id: cachedRank.rank_type,
              title: cachedRank.title,
              subtitle: "",
              songs: cachedRank.songs,
              page: 1,
              pageSize: cachedRank.songs.length,
              total: cachedRank.songs.length,
              pageable: false,
            });
          } else {
            // 缓存未命中时才请求接口
            const result = await rankList(p, id as RankType, fetchPage, 999);
            setDetail({
              category,
              id: result.rank_type,
              title: result.title,
              subtitle: "",
              songs: result.songs,
              page: 1,
              pageSize: result.songs.length,
              total: result.songs.length,
              pageable: false,
            });
          }
        } else {
          // 推荐板块：走全量接口（后端返回全部，详情页直接展示全量）
          const section = await recommendSection(p, id);
          setDetail({
            category,
            id: section.kind,
            title: section.title,
            subtitle: section.subtitle ?? "",
            songs: section.songs,
            page: 1,
            pageSize: section.songs.length,
            total: section.songs.length,
            pageable: false,
          });
        }
      } catch (error) {
        console.error(`板块 ${id} 加载失败:`, error);
        notify.error(`加载失败: ${error}`);
      } finally {
        setLoading(false);
      }
    },
    [category, id, rankCache],
  );

  // 初次加载 / provider 变化 / 翻页时重新拉取

  // 客户端挂载后从 localStorage 恢复缓存
  useEffect(() => {
    loadFromStorage(provider as MusicProvider);
  }, [provider, loadFromStorage]);
  useEffect(() => {
    if (!id) return;
    fetchDetail(provider as MusicProvider, 1);
  }, [provider, id, fetchDetail]);

  const refresh = useCallback(() => {
    fetchDetail(provider as MusicProvider, 1);
  }, [provider, fetchDetail]);

  /**
   * 播放某首歌（把当前页歌曲作为队列）。
   * 处理播放限制提示，行为与首页一致。
   */
  const playSong = useCallback(
    async (song: SearchSong, queueSongs: SearchSong[]) => {
      try {
        const songUrlResult = await getSongUrl(song.provider, song.platform_id);
        if (!songUrlResult.success || !songUrlResult.url) {
          const msg = songUrlResult.restriction?.message ?? "无法获取播放链接";
          const cat = songUrlResult.restriction?.category ?? "";
          if (
            cat === "login_required" ||
            cat === "vip_required" ||
            cat === "paid_required"
          ) {
            notify.warning(msg);
          } else {
            notify.error(msg);
          }
          return;
        }

        const tracks = queueSongs.map(searchSongToTrack);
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
    detail,
    loading,
    provider,
    refresh,
    playSong,
  } as const;
}
