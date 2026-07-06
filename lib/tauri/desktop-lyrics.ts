import { invoke } from "@tauri-apps/api/core";
import { emit, emitTo, listen, type UnlistenFn } from "@tauri-apps/api/event";

/** 桌面歌词窗口的固定 label（与 Rust 端常量保持一致） */
export const DESKTOP_LYRICS_LABEL = "desktop-lyrics";

/** 是否在 Tauri 环境中运行 */
export const isTauri =
  typeof window !== "undefined" &&
  ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);

// ========== Rust 命令封装 ==========

/** 打开桌面歌词窗口（已存在则聚焦） */
export function openDesktopLyrics(): Promise<void> {
  return invoke("open_desktop_lyrics");
}

/** 关闭桌面歌词窗口 */
export function closeDesktopLyrics(): Promise<void> {
  return invoke("close_desktop_lyrics");
}

/** 设置桌面歌词是否总在最前 */
export function setDesktopLyricsAlwaysOnTop(onTop: boolean): Promise<void> {
  return invoke("set_desktop_lyrics_always_on_top", { onTop });
}

/** 设置桌面歌词鼠标穿透锁定（锁定后点击直接穿过窗口） */
export function setDesktopLyricsPin(pin: boolean): Promise<void> {
  return invoke("set_desktop_lyrics_pin", { pin });
}

// ========== 跨窗口事件载荷类型 ==========

/** 主窗口 → 歌词窗口：切歌时下发的歌曲元数据 */
export interface DesktopLyricsTrackPayload {
  title: string;
  artist: string;
  provider?: string;
  platformId?: string;
  cover?: string;
}

/** 主窗口 → 歌词窗口：时间基准（用于歌词窗口本地推进时钟） */
export interface DesktopLyricsTickPayload {
  /** 基准播放时间（秒） */
  baseTime: number;
  /** 发送时刻的时间戳（Date.now()，毫秒） */
  at: number;
  /** 是否正在播放 */
  playing: boolean;
}

// ========== 事件名常量 ==========

export const EVT_DATA = "desktop-lyrics:data";
export const EVT_TICK = "desktop-lyrics:tick";
export const EVT_READY = "desktop-lyrics:ready";
export const EVT_CLOSED = "desktop-lyrics:closed";

// ========== 主窗口侧：向歌词窗口推送 ==========

/** 向桌面歌词窗口下发歌曲元数据 */
export function pushLyricsData(payload: DesktopLyricsTrackPayload): Promise<void> {
  if (!isTauri) return Promise.resolve();
  return emitTo(DESKTOP_LYRICS_LABEL, EVT_DATA, payload);
}

/** 向桌面歌词窗口下发时间基准 */
export function pushLyricsTick(payload: DesktopLyricsTickPayload): Promise<void> {
  if (!isTauri) return Promise.resolve();
  return emitTo(DESKTOP_LYRICS_LABEL, EVT_TICK, payload);
}

/** 主窗口监听桌面歌词窗口就绪（收到后立即补发当前数据） */
export function onLyricsWindowReady(cb: () => void): Promise<UnlistenFn> {
  return listen(EVT_READY, () => cb());
}

/** 主窗口监听桌面歌词窗口被关闭（用户手动关或 quit） */
export function onLyricsWindowClosed(cb: () => void): Promise<UnlistenFn> {
  return listen(EVT_CLOSED, () => cb());
}

// ========== 歌词窗口侧：向主窗口上报 / 监听 ==========

/** 歌词窗口加载完成后上报就绪 */
export function notifyLyricsReady(): Promise<void> {
  if (!isTauri) return Promise.resolve();
  return emit(EVT_READY);
}

/** 歌词窗口监听歌曲元数据 */
export function onLyricsData(
  cb: (payload: DesktopLyricsTrackPayload) => void,
): Promise<UnlistenFn> {
  return listen<DesktopLyricsTrackPayload>(EVT_DATA, (e) => cb(e.payload));
}

/** 歌词窗口监听时间基准 */
export function onLyricsTick(
  cb: (payload: DesktopLyricsTickPayload) => void,
): Promise<UnlistenFn> {
  return listen<DesktopLyricsTickPayload>(EVT_TICK, (e) => cb(e.payload));
}
