"use client";

import { Suspense } from "react";
import SectionDetailContent from "./SectionDetailContent";

/**
 * /home/detail?id=daily_songs 推荐板块详情页。
 * 用查询参数而非动态路由 [id]，避开 output:export 的 generateStaticParams 要求。
 * useSearchParams 需包裹 <Suspense>。
 */
export default function SectionDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">加载中...</div>
      }
    >
      <SectionDetailContent />
    </Suspense>
  );
}
