// 环境变量统一出口。
// 全项目对 process.env 的读取都集中在这里，便于校验、设默认值和类型约束，
// 避免裸写 process.env.XXX 散落各处。
// 注意：只有 NEXT_PUBLIC_ 前缀的变量才能在前端（浏览器）读到。

/** 判断是否在 Tauri 环境中 */
export const isTauri = typeof window !== "undefined" && "__TAURI__" in window;

export const env = {
  /** 后端 / 音乐服务 API 地址，来源见 .env.development / .env.production */
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000",
  /** Tauri 代理服务器地址（用于代理封面图片和音频流，避免跨域问题） */
  proxyBaseUrl: "http://127.0.0.1:3030",
} as const;

/**
 * 获取封面图片代理 URL
 * Tauri 环境下通过代理，开发环境直接返回原 URL
 */
export function getCoverUrl(url: string): string {
  if (!url) return "";
  if (!isTauri) return url;
  return `${env.proxyBaseUrl}/api/cover?url=${encodeURIComponent(url)}`;
}
