import { AccountSection, DesktopLyricsSection } from "@/components/settings";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";

/**
 * 设置页 /settings：账号信息 + 主题设置的统一入口。
 * 账号区由 AccountSection（client）处理登录/退出；主题区复用 ThemeSwitcher（client）。
 * 本页本身是服务端组件，仅组合 client 子组件。
 */
export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 p-6">
      <header>
        <h1 className="text-xl font-semibold text-foreground">设置</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理音源账号、桌面歌词与主题外观。
        </p>
      </header>

      {/* 账号信息 */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">账号</h2>
        <AccountSection />
      </section>

      {/* 主题设置 */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">主题</h2>
        <p className="text-xs text-muted-foreground">
          选择明暗模式与配色，设置会被记住。
        </p>
        <ThemeSwitcher />
      </section>

      {/* 桌面歌词 */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">桌面歌词</h2>
        <p className="text-xs text-muted-foreground">
          独立悬浮窗显示当前歌词，支持置顶、鼠标穿透与外观自定义。
        </p>
        <DesktopLyricsSection />
      </section>
    </div>
  );
}
