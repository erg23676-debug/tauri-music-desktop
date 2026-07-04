"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * 根路径 `/` 不渲染内容，仅作中转：客户端重定向到 /home（推荐页）。
 * 静态导出（Tauri）无服务端，不能用 next/navigation 的服务端 redirect()，故用客户端 replace。
 */
export default function RootRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/home");
  }, [router]);

  return null;
}
