"use client";

import { useCallback, useEffect, useState } from "react";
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

/** 详情页默认每页数量 */
const DEFAULT_PAGE_SIZE = 20;

interface UseSectionDetailArgs {
  category: SectionCategory;
  id: string;
}

/**
 * 板块详情 hook：按 category 派发到不同后端接口，统一归一化为 SectionDetail。
 *
 * - category === "rank"    → 走 rankList（分页：page/pageSize）
 * - category === "section" → 走 recommendSection（全量，前端切片展示，不支持翻页）
 *
 * 接口语义不一致是音乐平台本身的差异：排行榜是固定有序列表支持翻页，
 * 每日推荐/最新音乐是算法生成的一次性列表，平台不提供分页。
 */
export function useSectionDetail({ category, id }: UseSectionDetailArgs) {
  const provider = useProviderStore((s) => s.provider);
  const [detail, setDetail] = useState<SectionDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = DEFAULT_PAGE_SIZE;

  const fetchDetail = useCallback(
    async (p: MusicProvider, fetchPage: number) => {
      setLoading(true);
      try {
        if (category === "rank") {
          // 排行榜：走分页接口
          const result = await rankList(p, id as RankType, fetchPage, pageSize);
          setDetail({
            category,
            id: result.rank_type,
            title: result.title,
            subtitle: "",
            songs: result.songs,
            page: result.page,
            pageSize: result.page_size,
            total: result.total,
            pageable: true,
          });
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
            pageSize: section.songs.length || pageSize,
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
    [category, id, pageSize],
  );

  // 初次加载 / provider 变化 / 翻页时重新拉取
  useEffect(() => {
    if (!id) return;
    fetchDetail(provider as MusicProvider, page);
  }, [provider, id, page, fetchDetail]);

  /** 下一页（仅 rank 类可用） */
  const nextPage = useCallback(() => {
    if (!detail || !detail.pageable) return;
    const maxPage = Math.ceil(detail.total / detail.pageSize);
    if (page < maxPage) setPage((p) => p + 1);
  }, [detail, page]);

  /** 上一页（仅 rank 类可用） */
  const prevPage = useCallback(() => {
    if (!detail || !detail.pageable) return;
    if (page > 1) setPage((p) => p - 1);
  }, [detail, page]);

  /** 跳到指定页（仅 rank 类可用） */
  const goToPage = useCallback(
    (target: number) => {
      if (!detail || !detail.pageable) return;
      const maxPage = Math.max(1, Math.ceil(detail.total / detail.pageSize));
      const clamped = Math.min(Math.max(1, target), maxPage);
      setPage(clamped);
    },
    [detail],
  );

  /** 刷新当前页 */
  const refresh = useCallback(() => {
    fetchDetail(provider as MusicProvider, page);
  }, [provider, page, fetchDetail]);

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
    page,
    pageSize,
    provider,
    nextPage,
    prevPage,
    goToPage,
    refresh,
    playSong,
  } as const;
}
