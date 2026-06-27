import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";

/**
 * 主题页 /theme：选择明暗模式与配色。
 */
export default function ThemePage() {
  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-xl font-semibold text-foreground">主题</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        选择明暗模式与主题配色，设置会被记住。
      </p>

      <div className="mt-6">
        <ThemeSwitcher />
      </div>
    </div>
  );
}
