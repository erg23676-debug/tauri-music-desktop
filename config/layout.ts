// 布局相关尺寸常量集中出口，便于以后统一调整。

/** 顶栏默认高度（px） */
export const TITLEBAR_HEIGHT = 30;

/** 左区给 macOS 红绿灯让位的左 padding（px），约 70–80px */
export const TRAFFIC_LIGHT_INSET = 80;

/** 整页渐变背景默认起始色：纯透明（默认不显色）；页面用 setGradientColor 触发显色 */
export const DEFAULT_GRADIENT_COLOR = "transparent";

/** 渐变渐隐到透明的止点：越大颜色向下铺得越远 */
export const GRADIENT_FADE_STOP = "70%";

/** 渐变整体不透明度（0–1）：越小越淡、越有磨砂朦胧感，避免颜色过亮 */
export const GRADIENT_OPACITY = 0.3;

/** 渐变颜色变化的过渡时长：越大变化越缓慢 */
export const GRADIENT_TRANSITION = "1s";
