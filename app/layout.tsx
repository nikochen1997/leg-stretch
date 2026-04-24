import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/react";
import "./globals.css";

export const metadata: Metadata = {
  title: "LegStretch - AI 智能美腿",
  description: "只拉长腿部、背景不畸变的美腿工具",
};

export const viewport: Viewport = {
  themeColor: "#fff1f2",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body
        className="min-h-dvh bg-gradient-to-b from-rose-50 via-rose-100/30 to-rose-50/80
          text-rose-950"
      >
        {children}
        <Analytics />
      </body>
    </html>
  );
}
