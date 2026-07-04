"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  ArrowLeft,
  Sparkles,
  Search,
  ListMusic,
  User,
  Settings,
} from "lucide-react";
import { useUserStore } from "@/stores/user";
import { type MusicProvider } from "@/lib/tauri/commands";
import { GlassPill } from "@/components/ui";
import { LiquidGlass } from "@/components/ui";
import { ProviderToggle } from "@/components/layout/ProviderToggle";
import { SearchExpand } from "@/components/layout/SearchExpand";
import { UserWindow } from "@/components/layout/UserWindow";
import { useSearchStore } from "@/features/search";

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
  const [searchClosing, setSearchClosing] = useState(false);
  const rightAreaRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const userInfos = useUserStore((s) => s.userInfos);
  // 搜索关键词由 useSearchStore 统一管理，便于联想 hook 与 /search 页面共享
  const keyword = useSearchStore((s) => s.keyword);
  const setKeyword = useSearchStore((s) => s.setKeyword);

  useEffect(() => setIsMounted(true), []);

  const activeUser = isMounted
    ? PROVIDER_PRIORITY.map((p) => userInfos[p]).find((u) => u?.logged_in)
    : null;

  /** 提交搜索：跳转到 /search 并携带关键词。
   *  接受可选 kw 参数：点联想词时直接用传入的值，绕过闭包旧值。 */
  const handleSearch = (kw?: string) => {
    const q = (kw ?? keyword).trim();
    if (!q) return;
    router.push(`/search?q=${encodeURIComponent(q)}`);
    // 提交后自动关闭搜索框，收缩回导航栏
    startClose();
    // 动画时长与 search-expand 对齐（350ms），结束后清理状态
    window.setTimeout(() => {
      setSearchMode(false);
      setSearchClosing(false);
      setKeyword("");
    }, 350);
  };

  /** 关闭搜索框：收缩动画结束后调用，重置状态 */
  const closeSearch = () => {
    setSearchMode(false);
    setSearchClosing(false);
    setKeyword("");
  };

  /** 触发关闭：通知父组件开始 closing 阶段（导航项提前淡入） */
  const startClose = () => {
    setSearchClosing(true);
  };

  return (
    <nav
      className="absolute inset-x-0 top-0 z-20 flex items-center px-4"
      style={{ height: NAV_BAR_HEIGHT }}
    >
      {/* 左区：音源切换开关（决定接口取哪个平台数据） */}
      <ProviderToggle />

      {/* 中区：导航胶囊 / 搜索输入框（绝对定位重叠在同一中心，互不影响布局）。
          左右各放一个等宽的占位按钮：左侧为返回按钮（详情页可见，搜索时隐藏），
          右侧为始终 invisible 的等宽占位。两侧宽度恒等且对称，导航胶囊在任何状态下都以整页中心严格居中。 */}
      <div className="absolute left-1/2 top-0 flex h-full -translate-x-1/2 items-center gap-2">
        {/* 左侧返回按钮：详情页渲染；搜索框展开时仅 invisible 占位，保留宽度维持对称 */}
        {pathname.includes("/detail") && (
          <LiquidGlass borderRadius={999} className="h-8 w-8">
            <button
              type="button"
              onClick={() => router.back()}
              className={`flex h-full w-full cursor-pointer items-center justify-center transition-colors hover:text-primary ${
                !searchMode ? "text-foreground" : "pointer-events-none invisible"
              }`}
              aria-label="返回"
              aria-hidden={!searchMode ? undefined : true}
              tabIndex={!searchMode ? undefined : -1}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          </LiquidGlass>
        )}
        {/* 导航胶囊 */}
        {(!searchMode || searchClosing) && (
         <div
            className={`flex h-full items-stretch transition-all duration-300 ease-out ${
             searchClosing
               ? "opacity-100 scale-100"
               : searchMode
                 ? "opacity-0 scale-90 pointer-events-none"
                 : "opacity-100 scale-100"
           }`}
         >
            <GlassPill contentClassName="gap-1 px-1 py-1">
              <ul className="flex h-full items-center gap-1 whitespace-nowrap">
              {/* 首页 */}
              <li>
                <Link
                  href="/home"
                  className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm transition-colors ${
                    pathname === "/home" || pathname.startsWith("/home/")
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Sparkles className="h-4 w-4" />
                  <span>推荐</span>
                </Link>
              </li>

               {/* 搜索按钮 */}
                <li>
                  <button
                    type="button"
                    onClick={() => setSearchMode(true)}
                    className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm transition-colors ${
                      pathname === "/search" || pathname.startsWith("/search/")
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <Search className="h-4 w-4" />
                    <span>搜索</span>
                  </button>
                </li>

                {/* 歌单 */}
                <li>
                  <Link
                    href="/playlist"
                    className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm transition-colors ${
                      pathname === "/playlist" || pathname.startsWith("/playlist/")
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <ListMusic className="h-4 w-4" />
                    <span>歌单</span>
                  </Link>
                </li>
              </ul>
           </GlassPill>
         </div>
       )}

        {/* 右侧镜像占位：与左侧返回按钮完全相同的 LiquidGlass 结构，但内部永远 invisible，
            确保左右两侧渲染宽度逐像素一致，导航胶囊严格居中 */}
        {pathname.includes("/detail") && (
          <LiquidGlass borderRadius={999} className="h-8 w-8">
            <div className="invisible flex h-full w-full items-center justify-center" aria-hidden="true">
              <ArrowLeft className="h-4 w-4" />
            </div>
          </LiquidGlass>
        )}

        {/* 搜索输入框：绝对定位在同一中心，独立 LiquidGlass 胶囊 */}
        {searchMode && (
          <div className="absolute left-1/2 top-0 h-full -translate-x-1/2">
            <SearchExpand
              keyword={keyword}
              setKeyword={setKeyword}
              onSearch={handleSearch}
              onClose={closeSearch}
              onStartClose={startClose}
            />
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
