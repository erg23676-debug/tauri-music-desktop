"use client";

import Link from "next/link";
import { Calendar } from "lucide-react";
import type { RecommendSection } from "@/lib/tauri/commands";

interface DailyCardProps {
  section: RecommendSection;
}

/**
 * 每日推荐入口大卡片（类似网易云「每日推荐」）。
 * 左侧大封面 + 日期（日/星期），右侧歌曲预览。
 * 点击跳转到二级页面 /home/detail?id=daily_songs 查看完整列表。
 */
export function DailyCard({ section }: DailyCardProps) {
  // 取今天日期
  const now = new Date();
  const day = now.getDate();
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const weekday = weekdays[now.getDay()];
  const month = now.getMonth() + 1;

  // 取前 3 首歌名做预览
  const previewSongs = section.songs.slice(0, 3);

  return (
    <section className="mb-8">
      <Link
        href={`/home/detail?id=${section.kind}`}
        className="group flex cursor-pointer gap-4 overflow-hidden rounded-2xl border border-border/40 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-4 transition-all hover:border-primary/40 hover:shadow-lg"
      >
        {/* 左侧：日期块（模拟网易云日历风格） */}
        <div className="relative flex h-28 w-28 flex-shrink-0 flex-col items-center justify-center rounded-xl bg-primary/20 backdrop-blur-sm">
          <Calendar className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-primary/60" />
          <span className="text-3xl font-bold tabular-nums text-primary">
            {String(day).padStart(2, "0")}
          </span>
          <span className="mt-0.5 text-[10px] text-primary/80">
            {month}月 · {weekday}
          </span>
        </div>

        {/* 右侧：标题 + 歌曲预览 */}
        <div className="flex min-w-0 flex-1 flex-col justify-between py-1">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {section.title}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {section.subtitle || `${section.songs.length} 首歌曲`}
            </p>
          </div>

          {/* 预览歌曲名 */}
          {previewSongs.length > 0 && (
            <div className="space-y-0.5">
              {previewSongs.map((song, i) => (
                <p
                  key={`${song.id}-${i}`}
                  className="truncate text-xs text-muted-foreground"
                >
                  <span className="mr-1 tabular-nums text-primary/50">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {song.name}
                  <span className="ml-1 text-muted-foreground/60">
                    - {song.artist || "未知"}
                  </span>
                </p>
              ))}
            </div>
          )}
        </div>

        {/* 箭头指示 */}
        <div className="flex flex-shrink-0 items-center self-center pr-1 text-primary/40 transition-transform group-hover:translate-x-0.5 group-hover:text-primary">
          <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 5l7 7-7 7"
            />
          </svg>
        </div>
      </Link>
    </section>
  );
}
