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
  /** 付费类型：0=免费, 1=VIP, 4/8=付费专辑等（具体取值见各音源） */
  fee?: number;
  /** 是否需要 VIP 才能播放 */
  vip?: boolean;
  /** 标称音质描述（如 "无损 FLAC"），无数据时为空 */
  quality?: string;
}

/** 搜索联想条目 */
export interface SearchSuggestion {
  /** 关键词文本 */
  keyword: string;
  /** 命中类型：song / singer / album / playlist / default */
  kind: string;
  /** 对应平台 ID（若该联想项为单曲），便于直接播放/跳转 */
  platform_id: string;
  provider: string;
}

/** 播放限制分类 */
export interface PlaybackRestriction {
  /** login_required | paid_required | copyright_unavailable | trial_only | vip_required | url_unavailable */
  category: string;
  /** login | upgrade | purchase | switch_source */
  action: string;
  message: string;
  provider: string;
}

/** 获取播放链接的结构化返回值 */
export interface SongUrlResult {
  /** 播放链接，成功时为非空 URL，失败时为空字符串 */
  url: string;
  success: boolean;
  /** 失败时的限制信息；成功时为 null */
  restriction: PlaybackRestriction | null;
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
  // page / pageSize 在 Rust 端定义为 Option<i32>，传 undefined 会被序列化为 null 吗？
  // Tauri 对 undefined 字段不会发送，Rust 端对应 Option 将取 None。保持与原实现一致。
  return invoke<SearchSong[]>("search_songs", { keyword, page, pageSize, provider });
}

/**
 * 搜索联想（搜索建议）
 * @param keyword - 输入关键词
 * @param provider - 音源："qq" | "netease"
 * @returns 联想条目列表
 */
export function searchSuggestions(
  keyword: string,
  provider: MusicProvider,
): Promise<SearchSuggestion[]> {
  return invoke<SearchSuggestion[]>("search_suggestions", { keyword, provider });
}

/**
 * 获取播放链接（结构化结果，含播放限制分类）
 * @param provider - 平台标识："qq" | "netease"
 * @param platformId - 平台内的歌曲 ID
 * @returns 结构化结果；成功时 url 非空，失败时 restriction 不为 null
 */
export function getSongUrl(
  provider: string,
  platformId: string,
): Promise<SongUrlResult> {
  return invoke<SongUrlResult>("get_song_url", { provider, platformId });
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

/** 推荐板块 */
export interface RecommendSection {
  /** 板块标识：daily_songs / new_songs / new_album / hot_songs / top_list 等 */
  kind: string;
  /** 板块标题（中文，前端可直接显示） */
  title: string;
  /** 板块副标题 */
  subtitle: string;
  /** 板块包含的歌曲列表（统一为 SearchSong） */
  songs: SearchSong[];
}

/**
 * 推荐首页：返回多个板块（每日推荐 / 最新音乐 / 新歌榜 / 热歌榜 等）。
 * @param provider - 音源："qq" | "netease"
 * @returns 单个推荐板块（含歌曲列表）
 */
export function recommendSection(
  provider: MusicProvider,
  kind: string,
): Promise<RecommendSection> {
  return invoke<RecommendSection>("recommend_section", { provider, kind });
}

// ========== 排行榜相关命令 ==========

/** 排行榜类型（四种榜单） */
export type RankType = "surge" | "new" | "origin" | "hot";

/** 排行榜分页结果 */
export interface RankListResult {
  /** 榜单类型标识：surge / new / origin / hot */
  rank_type: RankType;
  /** 榜单标题（中文，前端可直接显示） */
  title: string;
  /** 当前页码（从 1 开始） */
  page: number;
  /** 每页数量 */
  page_size: number;
  /** 榜单歌曲总数（分页前） */
  total: number;
  /** 当前页的歌曲列表 */
  songs: SearchSong[];
}

/** 首页每个榜单的预览条数 */
export const RANK_HOME_PREVIEW_SIZE = 5;
/** 首页展示的四个榜单类型 */
export const RANK_HOME_TYPES: RankType[] = ["surge", "new", "origin", "hot"];

/**
 * 排行榜分页查询（统一的榜单接口）。
 * 后端先拉取榜单全量（有序列表），再按 page / pageSize 切片返回。
 *
 * - 首页场景：并行调用四种 rankType、page=1、pageSize=5 即可拿到四个板块的预览数据。
 * - 详情场景：传具体的 rankType + page 进行翻页。
 *
 * @param provider - 音源："qq" | "netease"
 * @param rankType - 榜单类型：surge(飙升榜) / new(新歌榜) / origin(原创榜) / hot(热歌榜)
 * @param page - 页码，默认 1
 * @param pageSize - 每页数量，默认 20
 */
export function rankList(
  provider: MusicProvider,
  rankType: RankType,
  page?: number,
  pageSize?: number,
): Promise<RankListResult> {
  return invoke<RankListResult>("rank_list", {
    provider,
        rankType,
        page,
        pageSize,
  });
}

// ========== 板块详情（统一归一化结构） ==========

/**
 * 详情页板块类别：
 * - "rank"   排行榜（走 rankList 分页接口）
 * - "section" 推荐板块（走 recommend_section 全量接口：daily_songs / new_songs 等）
 */
export type SectionCategory = "rank" | "section";

/** 详情页统一的板块数据结构（由 useSectionDetail 归一化产出） */
export interface SectionDetail {
  /** 板块类别 */
  category: SectionCategory;
  /** 板块/榜单标识：rank 类为 rankType(surge/new/origin/hot)，section 类为 kind(daily_songs/new_songs/...) */
  id: string;
  /** 板块标题（中文） */
  title: string;
  /** 板块副标题（可选，无则为空串） */
  subtitle: string;
  /** 当前页歌曲（rank 类为当前页切片；section 类为全量） */
  songs: SearchSong[];
  /** 当前页码（从 1 开始） */
  page: number;
  /** 每页数量 */
  pageSize: number;
  /** 歌曲总数（分页前） */
  total: number;
  /** 是否支持分页（rank 类支持，section 类为一次性全量、不支持翻页） */
  pageable: boolean;
  /** 推荐板块首页预览的歌曲数（仅 section 类有值，表示首页已截断展示的数量） */
  homePreviewSize?: number;
}
