import type { Metadata } from "next";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ThemeScript } from "@/components/theme/ThemeScript";
import { Toast } from "@/components/ui/Toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "TauriMusic",
  description: "A music desktop app powered by Tauri + Next.js",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* 防闪脚本须在首屏绘制前执行，放 body 首位 */}
        <ThemeScript />
        <ThemeProvider>{children}</ThemeProvider>
        <Toast />
      </body>
    </html>
  );
}
