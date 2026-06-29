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
