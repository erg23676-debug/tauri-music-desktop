"use client";

import { Sparkles, TrendingUp, Music2, Flame } from "lucide-react";
import type { RecommendSection, SearchSong } from "@/lib/tauri/commands";
import { SongCardRow } from "./SongCardRow";
import { RankList } from "./RankList";
import { DailyCard } from "./DailyCard";

interface RecommendSectionViewProps {
  section: RecommendSection;
  onPlay: (song: SearchSong, sectionSongs: SearchSong[]) => void;
}

/** 板块图标映射 */
const sectionIcons: Record<string, typeof Sparkles> = {
  daily_songs: Sparkles,
  new_songs: Music2,
  new_album: Music2,
  hot_songs: Flame,
  top_list: TrendingUp,
};

/**
 * 单个推荐板块。
 * 按 section.kind 自动选择不同布局：
 *   - daily_songs（每日推荐）→ DailyCard 大卡片入口，点击跳二级页面
 *   - new_songs（最新音乐）→ SongCardRow 大封面横滑卡片
 *   - hot_songs / top_list（热歌榜/排行榜）→ RankList 带排名序号的排行榜列表
 */
export function RecommendSectionView({
  section,
  onPlay,
}: RecommendSectionViewProps) {
  const Icon = sectionIcons[section.kind] ?? Music2;

  // 每日推荐：大卡片入口
  if (section.kind === "daily_songs") {
    return <DailyCard section={section} />;
  }

  // 最新音乐：横滑大封面卡片
  const isCardLayout = section.kind === "new_songs";

  return (
    <section className="mb-8">
      {/* 标题行 */}
      <div className="mb-3 flex items-baseline gap-2">
        <Icon className="h-4 w-4 flex-shrink-0 text-primary" />
        <h2 className="text-base font-semibold text-foreground">
          {section.title}
        </h2>
        {section.subtitle && (
          <span className="truncate text-xs text-muted-foreground">
            {section.subtitle}
          </span>
        )}
      </div>

      {/* 内容区：按 kind 分派布局 */}
      {isCardLayout ? (
        <SongCardRow
          songs={section.songs}
          onPlay={(song) => onPlay(song, section.songs)}
        />
      ) : (
        <RankList
          songs={section.songs}
          onPlay={(song) => onPlay(song, section.songs)}
        />
      )}
    </section>
  );
}
