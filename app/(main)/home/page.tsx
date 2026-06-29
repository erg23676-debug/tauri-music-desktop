"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useBackgroundStore } from "@/stores/background";
import {
  getCookie,
  getUserInfo,
  type MusicProvider,
  type UserInfo,
} from "@/lib/tauri/commands";
import { openLoginWindow } from "@/lib/tauri/login-window";

/** 登录配置 */
const LOGIN_CONFIGS: Record<
  MusicProvider,
  { name: string; color: string; icon: string }
> = {
  netease: {
    name: "网易云音乐",
    color: "#e11d48",
    icon: "🎵",
  },
  qq: {
    name: "QQ 音乐",
    color: "#1db954",
    icon: "🎶",
  },
};

/**
 * 首页 /home（带顶栏，位于 (main) 分组内）。
 * 提供网易云音乐和QQ音乐的登录入口。
 */
export default function HomePage() {
  const { setGradientColor, resetGradient } = useBackgroundStore();

  // 用户信息
  const [userInfos, setUserInfos] = useState<Record<MusicProvider, UserInfo | null>>({
    netease: null,
    qq: null,
  });
  const [isLoggingIn, setIsLoggingIn] = useState<Record<MusicProvider, boolean>>({
    netease: false,
    qq: false,
  });

  const colors = ["#1db954", "#e11d48", "#2563eb", "#ea580c"];

  // 检查登录状态并获取用户信息
  useEffect(() => {
    const checkLoginStatus = async () => {
      try {
        const neteaseInfo = await getUserInfo("netease");
        const qqInfo = await getUserInfo("qq");
        setUserInfos({
          netease: neteaseInfo.logged_in ? neteaseInfo : null,
          qq: qqInfo.logged_in ? qqInfo : null,
        });
      } catch (error) {
        console.error("获取用户信息失败:", error);
      }
    };
    checkLoginStatus();
  }, []);

  /** 打开登录窗口 */
  const handleLogin = async (provider: MusicProvider) => {
    setIsLoggingIn((prev) => ({ ...prev, [provider]: true }));

    try {
      await openLoginWindow(provider);
      // 登录成功，获取用户信息
      const info = await getUserInfo(provider);
      setUserInfos((prev) => ({
        ...prev,
        [provider]: info.logged_in ? info : null,
      }));
    } catch (error) {
      const errorMsg = String(error);
      if (!errorMsg.includes("超时")) {
        console.error("登录失败:", error);
      }
    } finally {
      setIsLoggingIn((prev) => ({ ...prev, [provider]: false }));
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold text-foreground">Home</h1>
      <p className="mt-1 text-sm text-muted-foreground">选择音源登录以使用完整功能</p>

      {/* 登录按钮区域 */}
      <div className="mt-6 flex items-center gap-4">
        {(Object.entries(LOGIN_CONFIGS) as [MusicProvider, typeof LOGIN_CONFIGS.netease][]).map(
          ([provider, config]) => {
            const userInfo = userInfos[provider];
            const isLoggedIn = !!userInfo;

            return (
              <button
                key={provider}
                type="button"
                onClick={() => handleLogin(provider)}
                disabled={isLoggingIn[provider]}
                className="flex items-center gap-3 rounded-lg px-6 py-4 text-white shadow-md transition-all hover:scale-105 hover:shadow-lg disabled:opacity-70 disabled:hover:scale-100"
                style={{ backgroundColor: config.color }}
              >
                {isLoggedIn && userInfo.avatar ? (
                  <img
                    src={userInfo.avatar}
                    alt={userInfo.nickname}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <span className="text-2xl">{config.icon}</span>
                )}
                <div className="text-left">
                  <div className="font-medium">
                    {isLoggedIn ? userInfo.nickname : config.name}
                  </div>
                  <div className="text-xs opacity-80">
                    {isLoggingIn[provider]
                      ? "登录中..."
                      : isLoggedIn
                        ? userInfo.vip_label
                        : "点击登录"}
                  </div>
                </div>
              </button>
            );
          },
        )}
      </div>

      {/* 原有的渐变背景演示 */}
      <div className="mt-8 border-t pt-6">
        <p className="text-sm text-muted-foreground">渐变背景演示</p>
        <div className="mt-4 flex items-center gap-2">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setGradientColor(c)}
              style={{ backgroundColor: c }}
              className="h-8 w-8 rounded-full ring-offset-2 hover:ring-2 hover:ring-ring"
            />
          ))}
          <button
            type="button"
            onClick={resetGradient}
            className="ml-2 rounded-md px-3 py-1.5 text-sm text-foreground hover:bg-muted"
          >
            清除
          </button>
        </div>
      </div>

      <Link
        href="/theme"
        className="mt-6 inline-block text-sm text-primary hover:underline"
      >
        前往主题设置 →
      </Link>
    </div>
  );
}
