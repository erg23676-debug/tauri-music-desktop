"use client";

import {
  GRADIENT_FADE_STOP,
  GRADIENT_OPACITY,
  GRADIENT_TRANSITION,
} from "@/config/layout";
import { useBackgroundStore } from "@/stores/background";

/**
 * 整页渐变背景层：铺满整个外壳（含顶栏区域），从窗口顶部散出一团柔光向下渐隐。
 * 叠在主背景（body 的 bg-background）之上、顶栏与页面内容之下；固定不随内容滚动。
 * 颜色由 useBackgroundStore 动态控制，默认透明（不显色）。
 *
 * 柔和处理：
 * - 用径向渐变（顶部中心散开的椭圆）替代直线渐变，消除清晰的水平边界，不死板。
 * - 锚点略移到画面上方外（50% -10%），最浓处在画面外，可见的是柔和过渡，避免顶部过亮。
 * - 整体降低不透明度 + 轻微模糊，营造磨砂朦胧感。
 * - 颜色放进已注册的 --gradient-color 变量并 transition，使换色平滑过渡（见 globals.css 的 @property）。
 */
export function GradientBackdrop() {
  const color = useBackgroundStore((s) => s.gradientColor);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -inset-16 z-0 blur-2xl"
      style={
        {
          opacity: GRADIENT_OPACITY,
          "--gradient-color": color,
          transition: `--gradient-color ${GRADIENT_TRANSITION} ease`,
          background: `radial-gradient(120% 110% at 50% -10%, var(--gradient-color) 0%, transparent ${GRADIENT_FADE_STOP})`,
        } as React.CSSProperties
      }
    />
  );
}
