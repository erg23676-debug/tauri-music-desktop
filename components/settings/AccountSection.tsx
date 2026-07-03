"use client";

import { useEffect, useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import { useUserStore } from "@/stores/user";
import { type MusicProvider } from "@/lib/tauri/commands";
import { openLoginWindow } from "@/lib/tauri/login-window";

/** 各音源登录配置：名称、品牌色、占位图标。 */
const LOGIN_CONFIGS: Record<
  MusicProvider,
  { name: string; color: string; icon: string }
> = {
  netease: { name: "网易云音乐", color: "#e11d48", icon: "🎵" },
  qq: { name: "QQ 音乐", color: "#1db954", icon: "🎶" },
};

/**
 * 账号管理区：列出各音源的登录状态，支持登录 / 退出。
 * 逻辑迁自原 home 页登录区。用户信息取自全局 useUserStore（localStorage 缓存）。
 * 用 isMounted 守卫：服务端与客户端首次渲染统一走"未登录"分支，挂载后再读缓存，
 * 避免 hydration 不匹配（头像/昵称客户端有缓存、服务端无）。
 */
export function AccountSection() {
  const [isMounted, setIsMounted] = useState(false);
  const { userInfos, isLoggingIn, fetchAllUserInfos, logoutProvider } =
    useUserStore();

  useEffect(() => {
    setIsMounted(true);
    fetchAllUserInfos();
  }, [fetchAllUserInfos]);

  /** 打开登录窗口；成功后清缓存并重新拉取用户信息。 */
  const handleLogin = async (provider: MusicProvider) => {
    useUserStore.setState((state) => ({
      isLoggingIn: { ...state.isLoggingIn, [provider]: true },
    }));

    try {
      await openLoginWindow(provider);
      useUserStore.getState().clearAllUserInfo();
      await fetchAllUserInfos();
    } catch (error) {
      const errorMsg = String(error);
      if (!errorMsg.includes("超时") && !errorMsg.includes("取消")) {
        console.error("登录失败:", error);
      }
    } finally {
      useUserStore.setState((state) => ({
        isLoggingIn: { ...state.isLoggingIn, [provider]: false },
      }));
    }
  };

  return (
    <div className="space-y-3">
      {(
        Object.entries(LOGIN_CONFIGS) as [MusicProvider, (typeof LOGIN_CONFIGS)[MusicProvider]][]
      ).map(([provider, config]) => {
        // 挂载前统一按未登录渲染，保证 SSR 一致
        const userInfo = isMounted ? userInfos[provider] : null;
        const isLoggedIn = !!userInfo;
        const busy = isMounted && isLoggingIn[provider];

        return (
          <div
            key={provider}
            className="flex items-center gap-3 rounded-lg border border-border bg-card/50 p-3"
          >
            {/* 头像 / 音源图标 */}
            <div
              className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-full text-lg"
              style={{ backgroundColor: config.color }}
            >
              {isLoggedIn && userInfo.avatar ? (
                <img
                  src={userInfo.avatar}
                  alt={userInfo.nickname}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{config.icon}</span>
              )}
            </div>

            {/* 名称与状态 */}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-foreground">
                {config.name}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {busy
                  ? "登录中..."
                  : isLoggedIn
                    ? `${userInfo.nickname} · ${userInfo.vip_label}`
                    : "未登录"}
              </div>
            </div>

            {/* 登录 / 退出按钮 */}
            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => logoutProvider(provider)}
                className="flex flex-none items-center gap-1 rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
                退出
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleLogin(provider)}
                disabled={busy}
                className="flex flex-none items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                登录
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
