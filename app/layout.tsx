import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { HydrationMarker } from "@/components/hydration-marker";

export const metadata: Metadata = {
  title: "AI Recruit | AI 求职与招聘助手",
  description:
    "AI Recruit 是面向求职者与招聘方的 AI 求职与招聘辅助平台，提供 AI 简历优化、智能岗位匹配、AI 面试模拟、简历智能解析、人岗匹配和候选人分析。",
  applicationName: "AI Recruit",
  keywords: [
    "AI 招聘",
    "AI 求职",
    "简历优化",
    "岗位匹配",
    "面试模拟",
    "简历解析",
    "候选人分析",
  ],
};

export const viewport: Viewport = {
  themeColor: "#06162e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="zh-CN" data-scroll-behavior="smooth">
      <body className="bg-white font-sans text-navy-950 antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-navy-950 focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
        >
          跳到主要内容
        </a>
        {children}
        <HydrationMarker />
      </body>
    </html>
  );
}
