import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tauri + Next.js + Typescript",
  description: "A Tauri App powered by Next.js",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
