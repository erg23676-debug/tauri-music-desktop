// 整页渐变背景的颜色状态。
// gradientColor 是渐变的"起始色"（顶部），向下渐隐到透明。
// 默认透明（不显色）；页面进入时调 setGradientColor 触发显色（如设为专辑封面主色），
// 离开页面用 resetGradient 还原为透明。
import { create } from "zustand";
import { DEFAULT_GRADIENT_COLOR } from "@/config/layout";

interface BackgroundState {
  /** 渐变起始色，支持任意 CSS 颜色或变量（hex / rgb / rgba / var(--x)） */
  gradientColor: string;
  setGradientColor: (color: string) => void;
  resetGradient: () => void;
}

export const useBackgroundStore = create<BackgroundState>((set) => ({
  gradientColor: DEFAULT_GRADIENT_COLOR,
  setGradientColor: (gradientColor) => set({ gradientColor }),
  resetGradient: () => set({ gradientColor: DEFAULT_GRADIENT_COLOR }),
}));
