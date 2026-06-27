import { TitleBar } from "@/components/layout/TitleBar";

/**
 * 应用外壳：顶栏常驻 + 主内容区独立滚动。
 * 由薄挂载点 app/(main)/layout.tsx 渲染，故所有带顶栏的页面共用同一条顶栏，切页不重渲染。
 */
export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <TitleBar />
      <main className="flex-1 overflow-hidden px-4">{children}</main>
    </div>
  );
}
