"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useUserStore } from "@/stores/user";
import { type MusicProvider } from "@/lib/tauri/commands";
import { openLoginWindow } from "@/lib/tauri/login-window";
import { LiquidGlass } from "@/components/ui";

/** 各音源登录配置：名称、品牌色、占位图标。 */
const LOGIN_CONFIGS: Record<
  MusicProvider,
  { name: string; color: string; icon: string }
> = {
  netease: { name: "网易云音乐", color: "#e11d48", icon: "🎵" },
  qq: { name: "QQ 音乐", color: "#1db954", icon: "🎶" },
};

/** 未登录时的功能描述。 */
const NOT_LOGGED_IN_DESC: Record<MusicProvider, string> = {
  netease: "未登录可试听非 VIP 歌曲 30 秒",
  qq: "未登录无法播放任何歌曲",
};

/**
 * 用户信息浮层：显示在触发胶囊下方，失焦（点击外部）自动消失。
 * 同时展示两个音源（网易云音乐 / QQ音乐）的登录状态：
 * - 已登录：显示用户头像 + 昵称 + VIP 标签 + 已登录状态点
 * - 未登录：显示品牌色占位圆 + 名称 + 功能描述 + 未登录状态点
 * 整行可点击：未登录触发登录，已登录触发退出（无独立按钮）。
 * 通过 portal 渲染到 body（fixed 定位），避免父级 overflow 裁剪。
 */
export function UserWindow({
  isOpen,
  onClose,
  triggerRef,
}: {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const popoverRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const userInfos = useUserStore((s) => s.userInfos);
  const isLoggingIn = useUserStore((s) => s.isLoggingIn);
  const fetchAllUserInfos = useUserStore((s) => s.fetchAllUserInfos);

  // 打开时定位到触发器下方，右对齐
  useEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setPos({
      top: rect.bottom + 6,
      right: window.innerWidth - rect.right,
    });
  }, [isOpen, triggerRef]);

  // 打开时刷新用户信息
  useEffect(() => {
    if (isOpen) fetchAllUserInfos();
  }, [isOpen, fetchAllUserInfos]);

  // 点击外部关闭（失焦自动消失）
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t)) return;
      if (popoverRef.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen, onClose, triggerRef]);

  /** 打开登录窗口；成功后刷新用户信息。 */
  const handleLogin = async (provider: MusicProvider) => {
    useUserStore.setState((s) => ({
      isLoggingIn: { ...s.isLoggingIn, [provider]: true },
    }));
    try {
      await openLoginWindow(provider);
      useUserStore.getState().clearAllUserInfo();
      await fetchAllUserInfos();
    } catch (error) {
      const msg = String(error);
      if (!msg.includes("超时") && !msg.includes("取消"))
        console.error("登录失败:", error);
    } finally {
      useUserStore.setState((s) => ({
        isLoggingIn: { ...s.isLoggingIn, [provider]: false },
      }));
    }
  };

  /** 整行点击：未登录触发登录；已登录跳转设置页。 */
  const handleRowClick = (provider: MusicProvider, isLoggedIn: boolean) => {
    if (!isLoggedIn) {
      handleLogin(provider);
    } else {
      onClose();
      router.push("/settings");
    }
  };

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={popoverRef}
      style={{ position: "fixed", top: pos.top, right: pos.right, zIndex: 50 }}
    >
      <LiquidGlass borderRadius={16}>
        <div className="w-56 p-1.5">
          {/* 两个音源卡片：同一行横向排列 */}
          <div className="flex gap-1.5">
            {(
              Object.entries(LOGIN_CONFIGS) as [
                MusicProvider,
                (typeof LOGIN_CONFIGS)[MusicProvider],
              ][]
            ).map(([provider, config]) => {
              const info = userInfos[provider];
              const isLoggedIn = !!info?.logged_in;
              const busy = isLoggingIn[provider];

              return (
                <button
                  key={provider}
                  type="button"
                  disabled={busy}
                  onClick={() => handleRowClick(provider, isLoggedIn)}
                  className="flex flex-1 cursor-pointer flex-col items-center gap-1.5 rounded-lg p-2 text-center transition-colors hover:bg-muted/60 disabled:cursor-default disabled:opacity-90"
                >
                  {/* 头像 / 品牌色占位圆 + 会员角标 */}
                  <div className="relative">
                    {isLoggedIn && info!.avatar ? (
                      <img
                        src={info!.avatar}
                        alt={info!.nickname}
                        className="h-9 w-9 flex-none rounded-full object-cover"
                      />
                    ) : (
                      <span
                        className="flex h-9 w-9 flex-none items-center justify-center rounded-full text-sm text-white"
                        style={{ backgroundColor: config.color }}
                      >
                        {config.icon}
                      </span>
                    )}
                    {/* 会员角标：右下角 V 字徽章，用平台主题色 */}
                    {isLoggedIn && info!.vip_label && (
                      <span
                        className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-background text-[9px] font-bold leading-none text-white"
                        style={{ backgroundColor: config.color }}
                        title={info!.vip_label}
                      >
                        V
                      </span>
                    )}
                  </div>

                  {/* 名称 */}
                  <div className="min-w-0 w-full">
                    <div className="truncate text-xs font-medium text-foreground">
                      {isLoggedIn ? info!.nickname : config.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </LiquidGlass>
    </div>,
    document.body,
  );
}
