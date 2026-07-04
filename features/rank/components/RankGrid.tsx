"use client";

import type { RankListResult, SearchSong } from "@/lib/tauri/commands";
import { RankCard } from "./RankCard";

interface RankGridProps {
  ranks: RankListResult[];
  onPlay: (song: SearchSong, sectionSongs: SearchSong[]) => void;
}

/**
 * 四个榜单的网格布局（2 列 × 2 行）。
 * 每个榜单用 RankCard 展示前 N 名。
 */
export function RankGrid({ ranks, onPlay }: RankGridProps) {
  if (ranks.length === 0) return null;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {ranks.map((rank) => (
        <RankCard
          key={rank.rank_type}
          rank={rank}
          onPlay={onPlay}
        />
      ))}
    </div>
  );
}
