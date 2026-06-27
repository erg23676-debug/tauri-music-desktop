"use client";

import Link from "next/link";
import { useBackgroundStore } from "@/stores/background";

/**
 * 首页 /home（带顶栏，位于 (main) 分组内）。
 * 目前含一组临时按钮，用于演示整页渐变背景的触发；后续替换为实际内容。
 */
export default function HomePage() {
  const { setGradientColor, resetGradient } = useBackgroundStore();

  const colors = ["#1db954", "#e11d48", "#2563eb", "#ea580c"];

  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold text-foreground">Home</h1>
      <p className="mt-1 text-sm text-muted-foreground">点击下面的色块触发整页渐变背景</p>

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

      <Link
        href="/theme"
        className="mt-6 inline-block text-sm text-primary hover:underline"
      >
        前往主题设置 →
      </Link>
    </div>
  );
}
