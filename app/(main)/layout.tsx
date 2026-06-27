import { MainLayout } from "@/components/layout";

/**
 * (main) 路由分组的薄挂载点：把分组内所有页面套进应用外壳 MainLayout。
 * 分组括号不影响 URL（/ 仍是 /）。root app/layout.tsx 保持纯净、不动。
 */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <MainLayout>{children}</MainLayout>;
}
