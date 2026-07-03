"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  Home,
  Search,
  ListMusic,
  User,
  Settings,
} from "lucide-react";
import { useUserStore } from "@/stores/user";
import { type MusicProvider } from "@/lib/tauri/commands";
import { GlassPill } from "@/components/ui";
import { ProviderToggle } from "@/components/layout/ProviderToggle";
import { SearchExpand } from "@/components/layout/SearchExpand";
import { UserWindow } from "@/components/layout/UserWindow";

/** 导航项配置：路径、标签、图标。搜索项单独处理（展开为搜索框）。 */
const NAV_ITEMS = [
  { href: "/home", label: "首页", icon: Home },
  { href: "/playlist", label: "歌单", icon: ListMusic },
] as const;

/** 优先展示的音源顺序：用于在顶栏右侧挑一个已登录用户展示。 */
const PROVIDER_PRIORITY: MusicProvider[] = ["netease", "qq"];

/** 导航栏固定高度（px）：贴合内容、无额外上下留白；MainLayout 用它给内容区留出顶部 padding，避免初始内容被悬浮导航遮挡。 */
export const NAV_BAR_HEIGHT = 36;

/**
 * 全局导航栏：挂在 MainLayout 内、悬浮于内容区上方（absolute 定位）。
 * 三区结构：左留空、中为页面导航、右为用户信息 + 设置按钮。
 * 中区为整体胶囊形液态玻璃容器（LiquidGlass），用 absolute left-1/2 居中到整页中心，
 * 不受右区宽度影响。当前路由项高亮（基于 usePathname）；用户信息取自全局 useUserStore。
 */
export function NavBar() {
  const [isMounted, setIsMounted] = useState(false);
  const [showUserWindow, setShowUserWindow] = useState(false);
  const [searchMode, setSearchMode] = useState(false);
  const [keyword, setKeyword] = useState("");
  const rightAreaRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const userInfos = useUserStore((s) => s.userInfos);

  useEffect(() => setIsMounted(true), []);

  const activeUser = isMounted
    ? PROVIDER_PRIORITY.map((p) => userInfos[p]).find((u) => u?.logged_in)
    : null;

  /** 提交搜索：跳转到 /search 并携带关键词 */
  const handleSearch = () => {
    if (!keyword.trim()) return;
    router.push(`/search?q=${encodeURIComponent(keyword.trim())}`);
  };

  /** 关闭搜索框并清空 */
  const closeSearch = () => {
    setSearchMode(false);
    setKeyword("");
  };

  return (
    <nav
      className="absolute inset-x-0 top-0 z-20 flex items-center px-4"
      style={{ height: NAV_BAR_HEIGHT }}
    >
      {/* 左区：音源切换开关（决定接口取哪个平台数据） */}
      <ProviderToggle />

      {/* 中区：导航胶囊 / 搜索框（展开动画切换） */}
      <div className="absolute left-1/2 top-0 h-full -translate-x-1/2 flex items-stretch">
        {searchMode ? (
          /* 搜索框模式：从搜索项宽度展开的输入框 */
          <SearchExpand
            keyword={keyword}
            setKeyword={setKeyword}
            onSearch={handleSearch}
            onClose={closeSearch}
          />
        ) : (
          /* 导航胶囊模式 */
          <div className="animate-nav-collapse">
          <GlassPill contentClassName="gap-1 px-1 py-1">
            <ul className="flex items-center gap-1">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active =
                  pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors ${
                        active
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </Link>
                  </li>
                );
              })}
              {/* 搜索按钮：点击展开搜索框 */}
              <li>
                <button
                  type="button"
                  onClick={() => setSearchMode(true)}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors ${
                    pathname === "/search" || pathname.startsWith("/search/")
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Search className="h-4 w-4" />
                  <span>搜索</span>
                </button>
              </li>
            </ul>
          </GlassPill>
          </div>
        )}
      </div>

      {/* 右区：用户信息 + 设置按钮，整体液态玻璃胶囊，推到最右 */}
      <div className="ml-auto" ref={rightAreaRef}>
        <GlassPill contentClassName="gap-1 py-1 pl-1 pr-1.5">
          <button
            type="button"
            onClick={() => setShowUserWindow((v) => !v)}
            className="flex cursor-pointer items-center gap-2 rounded-full py-0.5 pl-1 pr-2 transition-colors hover:bg-muted/60"
            title={activeUser ? activeUser.nickname : "未登录"}
          >
            {activeUser?.avatar ? (
              <img
                src={activeUser.avatar}
                alt={activeUser.nickname}
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <User className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="max-w-[8rem] truncate text-xs text-foreground">
              {activeUser ? activeUser.nickname : "未登录"}
            </span>
          </button>

          <span className="h-4 w-px flex-none bg-border" />

          <Link
            href="/settings"
            className="flex cursor-pointer items-center rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            title="设置"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </GlassPill>
      </div>

      {/* 用户信息浮层（胶囊下方，失焦自动消失） */}
      <UserWindow
        isOpen={showUserWindow}
        onClose={() => setShowUserWindow(false)}
        triggerRef={rightAreaRef}
      />
    </nav>
  );
}
