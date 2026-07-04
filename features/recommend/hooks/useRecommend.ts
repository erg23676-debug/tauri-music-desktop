"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getSongUrl,
  recommendSection,
  type MusicProvider,
  type RecommendSection,
  type SearchSong,
} from "@/lib/tauri/commands";
import { notify } from "@/stores/notification";
import { useProviderStore } from "@/stores/provider";
import { usePlayerStore } from "@/stores/player";
import { searchSongToTrack } from "@/features/search/types";
import { useRecommendStore } from "../store";

/** 各 provider 支持的板块 kind 列表 */
const PROVIDER_SECTIONS: Record<string, string[]> = {
  netease: ["daily_songs", "new_songs", "hot_songs"],
  qq: ["new_songs", "hot_songs"],
};

/** 首页每个板块预览展示的歌曲数（截断在前端做，后端返回全部） */
const HOME_PREVIEW_LIMIT = 12;

/**
 * 推荐页编排 hook。
 * 监听当前音源 provider，按板块独立并行拉取（后端返回全部，前端截断预览）。
 * 每个板块独立加载、独立容错，互不阻塞。
 */
export function useRecommend() {
  const provider = useProviderStore((s) => s.provider);
  const [sections, setSections] = useState<RecommendSection[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchAll = useCallback(async (p: MusicProvider) => {
    const kinds = PROVIDER_SECTIONS[p] ?? [];
    setLoading(true);

    // 并行拉取所有板块（后端返回全部歌曲），各自独立容错
    const results = await Promise.allSettled(
      kinds.map((kind) => recommendSection(p, kind)),
    );

    const ok: RecommendSection[] = [];
    for (const r of results) {
      if (r.status === "fulfilled" && r.value.songs.length > 0) {
        // 首页预览：前端截断展示数量
        ok.push({
          ...r.value,
          songs: r.value.songs.slice(0, HOME_PREVIEW_LIMIT),
        });
      }
    }

    setSections(ok);
    useRecommendStore.getState().setSections(ok);
    setLoading(false);
  }, []);

  // 音源变化时自动重新拉取
  useEffect(() => {
    fetchAll(provider as MusicProvider);
  }, [provider, fetchAll]);

  /** 单独拉取某个板块的全部歌曲（用于二级详情页，不限数量） */
  const fetchSection = useCallback(
    async (kind: string): Promise<RecommendSection | undefined> => {
      try {
        const section = await recommendSection(provider as MusicProvider, kind);
        // 更新 store 缓存
        const prev = useRecommendStore.getState().sections;
        const next = prev.some((s) => s.kind === kind)
          ? prev.map((s) => (s.kind === kind ? section : s))
          : [...prev, section];
        useRecommendStore.getState().setSections(next);
        return section;
      } catch (error) {
        console.error(`板块 ${kind} 加载失败:`, error);
        return undefined;
      }
    },
    [provider],
  );

  /** 播放推荐板块中的某首歌（带整个板块歌曲作为队列） */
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
    sections,
    loading,
    provider,
    refresh: () => fetchAll(provider as MusicProvider),
    fetchSection,
    playSong,
  } as const;
}
