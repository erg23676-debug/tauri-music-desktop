// 用户信息缓存状态（Zustand）。
// 用户信息需要跨页面共享（任意页面都能读取当前登录用户），所以放全局 stores/。
import { create } from "zustand";
import {
  getAllUserInfos,
  logout,
  type MusicProvider,
  type UserInfo,
} from "@/lib/tauri/commands";

const LOADED_KEY = "user-infos-loaded";

interface UserState {
  /** 各音源的用户信息缓存 */
  userInfos: Record<MusicProvider, UserInfo | null>;
  /** 各音源的登录状态 */
  isLoggingIn: Record<MusicProvider, boolean>;
  /** 是否已加载过用户信息 */
  isLoaded: boolean;

  /** 批量获取所有已登录平台的用户信息（只调用一次后端接口） */
  fetchAllUserInfos: () => Promise<void>;
  /** 退出登录（清除 Cookie 并移除缓存） */
  logoutProvider: (provider: MusicProvider) => Promise<void>;
  /** 清除所有用户信息缓存 */
  clearAllUserInfo: () => void;
}

export const useUserStore = create<UserState>((set, get) => ({
  userInfos: {
    netease: null,
    qq: null,
  },
  isLoggingIn: {
    netease: false,
    qq: false,
  },
  isLoaded: typeof window !== "undefined" && localStorage.getItem(LOADED_KEY) === "1",

  fetchAllUserInfos: async () => {
    // 如果已加载过，直接返回
    if (get().isLoaded) {
      return;
    }

    try {
      const infos = await getAllUserInfos();
      set({
        userInfos: {
          netease: infos.netease?.logged_in ? infos.netease : null,
          qq: infos.qq?.logged_in ? infos.qq : null,
        },
        isLoaded: true,
      });
      localStorage.setItem(LOADED_KEY, "1");
    } catch (error) {
      console.error("获取用户信息失败:", error);
      set({ isLoaded: true }); // 即使失败也标记为已加载，避免重复请求
      localStorage.setItem(LOADED_KEY, "1");
    }
  },

  logoutProvider: async (provider) => {
    try {
      await logout(provider);
      // 清除该平台的缓存
      set((state) => ({
        userInfos: { ...state.userInfos, [provider]: null },
      }));
    } catch (error) {
      console.error(`退出 ${provider} 登录失败:`, error);
    }
  },

  clearAllUserInfo: () => {
    set({
      userInfos: { netease: null, qq: null },
      isLoaded: false,
    });
    localStorage.removeItem(LOADED_KEY);
  },
}));
