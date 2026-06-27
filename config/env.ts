// 环境变量统一出口。
// 全项目对 process.env 的读取都集中在这里，便于校验、设默认值和类型约束，
// 避免裸写 process.env.XXX 散落各处。
// 注意：只有 NEXT_PUBLIC_ 前缀的变量才能在前端（浏览器）读到。

export const env = {
  /** 后端 / 音乐服务 API 地址，来源见 .env.development / .env.production */
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000",
} as const;
