// Tauri 命令统一封装。所有调用 Rust 后端（invoke）的入口都集中在这里，
// 用具名函数 + 类型签名包住裸字符串命令名，避免命令名散落各处、参数类型不一致。
// 对应 Rust 端 src-tauri/src/lib.rs 里的 #[tauri::command]。
import { invoke } from "@tauri-apps/api/core";

/** 对应 Rust 的 greet 命令 */
export function greet(name: string): Promise<string> {
  return invoke<string>("greet", { name });
}

// ========== Cookie 相关命令 ==========

/** 音源类型 */
export type MusicProvider = "qq" | "netease";

/**
 * 保存 Cookie 到本地文件
 * @param provider - 音源类型："qq" | "netease"
 * @param cookieText - Cookie 字符串
 */
export function saveCookie(
  provider: MusicProvider,
  cookieText: string,
): Promise<void> {
  return invoke("save_cookie", { provider, cookieText });
}

/**
 * 从本地文件读取 Cookie
 * @param provider - 音源类型："qq" | "netease"
 * @returns Cookie 字符串，不存在时返回空字符串
 */
export function getCookie(provider: MusicProvider): Promise<string> {
  return invoke("get_cookie", { provider });
}

// ========== 用户信息相关命令 ==========

/** 用户信息 */
export interface UserInfo {
  provider: string;
  logged_in: boolean;
  user_id: string;
  nickname: string;
  avatar: string;
  vip_label: string;
}

/**
 * 批量获取所有已登录平台的用户信息
 * 只会调用一次后端接口，后端分别获取各平台信息
 * @returns 各平台用户信息的映射，未登录的平台不会包含在结果中
 */
export function getAllUserInfos(): Promise<Record<MusicProvider, UserInfo>> {
  return invoke("get_all_user_infos");
}

/**
 * 退出登录（清除指定平台的 Cookie）
 * @param provider - 音源类型："qq" | "netease"
 */
export function logout(provider: MusicProvider): Promise<void> {
  return invoke("logout", { provider });
}

// ========== 搜索相关命令 ==========

/** 搜索结果歌曲 */
export interface SearchSong {
  id: string;
  name: string;
  artist: string;
  album: string;
  cover: string;
  duration: number;
  provider: string;
  platform_id: string;
}

/**
 * 搜索歌曲（按指定音源 provider 仅请求该平台）
 * @param keyword - 搜索关键词
 * @param page - 页码，默认 1
 * @param pageSize - 每页数量，默认 20
 * @param provider - 音源："qq" | "netease"
 * @returns 搜索结果列表
 */
export function searchSongs(
  keyword: string,
  page: number | undefined,
  pageSize: number | undefined,
  provider: MusicProvider,
): Promise<SearchSong[]> {
  return invoke("search_songs", { keyword, page, pageSize, provider });
}

/**
 * 获取播放链接
 * @param provider - 平台标识："qq" | "netease"
 * @param platformId - 平台内的歌曲 ID
 * @returns 播放链接 URL
 */
export function getSongUrl(
  provider: string,
  platformId: string,
): Promise<string> {
  return invoke("get_song_url", { provider, platformId });
}

// ========== 歌词相关命令 ==========

/** 歌词行 */
export interface LyricWord {
  t: number;  // 开始时间（秒）
  d: number;  // 持续时间（秒）
  text: string;  // 文本
  c0: number;  // 起始字符索引
  c1: number;  // 结束字符索引
}

export interface LyricLine {
  time: number;
  text: string;
  duration: number;  // 持续时间（秒）
  words: LyricWord[];  // 逐字数据
  char_count: number;  // 字符总数
}

/**
 * 获取歌词
 * @param provider - 平台标识："qq" | "netease"
 * @param platformId - 平台内的歌曲 ID
 * @returns 歌词数据
 */
export function getLyrics(
  provider: string,
  platformId: string,
): Promise<LyricLine[]> {
  return invoke("get_lyrics", { provider, platformId });
}
