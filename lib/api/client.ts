// HTTP 请求统一封装。所有访问后端 API 的请求都走这里，
// 统一拼接 baseUrl、设置默认 headers、处理错误。
import { env } from "@/config/env";

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${env.apiBaseUrl}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });

  if (!res.ok) {
    throw new Error(`API ${res.status} ${res.statusText} @ ${path}`);
  }

  return res.json() as Promise<T>;
}
