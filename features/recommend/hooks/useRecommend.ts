"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getSongUrl,
  recommendHome,
  type MusicProvider,
  type RecommendSection,
  type SearchSong,
} from "@/lib/tauri/commands";
import { notify } from "@/stores/notification";
import { useProviderStore } from "@/stores/provider";
import { usePlayerStore } from "@/stores/player";
import { searchSongToTrack } from "@/features/search/types";
import { useRecommendStore } from "../store";

/**
 * 推荐页编排 hook。
 * 监听当前音源 provider，自动拉取推荐板块数据。
 * 暴露 refresh()、playSong() 等动作。
 */
export function useRecommend() {
  const provider = useProviderStore((s) => s.provider);
  const [sections, setSections] = useState<RecommendSection[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchRecommend = useCallback(
    async (p: MusicProvider) => {
      setLoading(true);
      try {
        const data = await recommendHome(p);
        setSections(data);
        // 同步写入全局 store，供 /home/[id] 详情页读取
        useRecommendStore.getState().setSections(data);
      } catch (error) {
        console.error("推荐加载失败:", error);
        notify.error(`推荐加载失败: ${error}`);
        setSections([]);
        useRecommendStore.getState().setSections([]);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // 音源变化时自动重新拉取
  useEffect(() => {
    fetchRecommend(provider as MusicProvider);
  }, [provider, fetchRecommend]);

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
    refresh: () => fetchRecommend(provider as MusicProvider),
    playSong,
  } as const;
}
