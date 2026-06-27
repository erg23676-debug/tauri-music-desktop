import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Tauri 把前端当静态文件打包运行，没有 Node 服务器，必须静态导出
  output: "export",
  // 静态导出下无法使用 Next 的图片优化服务
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
