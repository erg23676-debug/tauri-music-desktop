// 搜索结果/联想条目相关派生类型与工具。
// SearchSong 类型本身来自 @/lib/tauri/commands，这里只放本模块内的派生类型与转换工具。
import type { SearchSong } from "@/lib/tauri/commands";
import type { Track } from "@/features/player/types";

/** 搜索结果转换为队列中可播放的 Track（url 留空，由播放器在播放时按需获取） */
export function searchSongToTrack(song: SearchSong): Track {
  return {
    id: song.id,
    title: song.name,
    artist: song.artist,
    url: "",
    duration: song.duration,
    cover: song.cover,
    provider: song.provider,
    platformId: song.platform_id,
  };
}

/** 时长格式化：毫秒 -> m:ss */
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}:${remaining.toString().padStart(2, "0")}`;
}

/** 显示用平台标签 */
export function providerLabel(provider: string): string {
  return provider === "qq" ? "QQ音乐" : "网易云";
}