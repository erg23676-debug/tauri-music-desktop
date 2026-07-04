"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getSongUrl,
  rankList,
  RANK_HOME_PREVIEW_SIZE,
  RANK_HOME_TYPES,
  type MusicProvider,
  type RankListResult,
  type RankType,
  type SearchSong,
} from "@/lib/tauri/commands";
import { notify } from "@/stores/notification";
import { useProviderStore } from "@/stores/provider";
import { usePlayerStore } from "@/stores/player";
import { searchSongToTrack } from "@/features/search/types";

/**
 * 排行榜 hook（首页场景）。
 * 监听当前音源 provider，并行拉取四个榜单（飙升/新歌/原创/热歌）的第 1 页前 N 条。
 * 每个榜单独立加载、独立容错，互不阻塞。
 */
export function useRank() {
  const provider = useProviderStore((s) => s.provider);
  const [ranks, setRanks] = useState<RankListResult[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchAll = useCallback(async (p: MusicProvider) => {
    setLoading(true);

    // 并行拉取四个榜单的第 1 页前 N 条
    const results = await Promise.allSettled(
      RANK_HOME_TYPES.map((t) => rankList(p, t, 1, RANK_HOME_PREVIEW_SIZE)),
    );

    // 按 RANK_HOME_TYPES 的固定顺序输出（即使某个榜单失败也不打乱顺序）
    const ok: RankListResult[] = [];
    RANK_HOME_TYPES.forEach((t, i) => {
      const r = results[i];
      if (r?.status === "fulfilled" && r.value.songs.length > 0) {
        ok.push(r.value);
      }
    });

    setRanks(ok);
    setLoading(false);
  }, []);

  // 音源变化时自动重新拉取
  useEffect(() => {
    fetchAll(provider as MusicProvider);
  }, [provider, fetchAll]);

  /**
   * 播放榜单中的某首歌，把整个榜单歌曲作为播放队列。
   * 与 useRecommend.playSong 行为一致：处理播放限制提示。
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
    refresh: () => fetchAll(provider as MusicProvider),
    playSong,
  } as const;
}
