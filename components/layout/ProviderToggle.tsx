"use client";

import { useEffect, useState } from "react";
import { useProviderStore } from "@/stores/provider";
import { type MusicProvider } from "@/lib/tauri/commands";
import { GlassPill } from "@/components/ui";

/** 可选音源及显示标签。 */
const PROVIDERS: { key: MusicProvider; label: string }[] = [
  { key: "netease", label: "网易云音乐" },
  { key: "qq", label: "QQ音乐" },
];

/**
 * 音源切换开关：整体胶囊形液态玻璃容器，在网易云音乐 / QQ音乐 之间二选一。
 * 选中项写入全局 useProviderStore（持久化），决定接口取哪个平台的数据。
 * 用 isMounted 守卫：服务端与客户端首次渲染统一按默认（网易云音乐），
 * 挂载后再读 localStorage 缓存，避免 hydration 不匹配。
 */
export function ProviderToggle() {
  const [isMounted, setIsMounted] = useState(false);
  const provider = useProviderStore((s) => s.provider);
  const setProvider = useProviderStore((s) => s.setProvider);

  useEffect(() => setIsMounted(true), []);

  const active = isMounted ? provider : "netease";

  return (
    <GlassPill stretch contentClassName="gap-1 px-1 py-1">
      {PROVIDERS.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => setProvider(p.key)}
          className={`flex h-full cursor-pointer items-center rounded-full px-2.5 text-xs transition-colors ${
            active === p.key
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {p.label}
        </button>
      ))}
    </GlassPill>
  );
}
