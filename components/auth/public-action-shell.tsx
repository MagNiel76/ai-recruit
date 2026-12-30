import Link from "next/link";
import type { ReactNode } from "react";

import { ArrowRightIcon } from "@/components/icons";
import { Logo } from "@/components/logo";

export function PublicActionShell({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f4f7fb]">
      <header className="flex h-[72px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <Link href="/" aria-label="AI Recruit 首页">
          <Logo />
        </Link>
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-slate-500 transition-colors hover:bg-white hover:text-navy-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          返回登录
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-xl flex-col px-5 pb-16 pt-8 outline-none sm:px-8 sm:pt-12"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
          {eyebrow}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy-950 sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
        <div className="mt-6 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_24px_70px_-48px_rgba(6,22,46,0.45)] sm:p-7">
          {children}
        </div>
        <p className="mt-5 text-center text-[11px] leading-5 text-slate-500">
          继续操作即表示你已阅读
          <Link href="/legal/terms" className="mx-1 font-semibold text-blue-700 hover:text-blue-800">
            用户协议
          </Link>
          、
          <Link href="/legal/privacy" className="mx-1 font-semibold text-blue-700 hover:text-blue-800">
            隐私政策
          </Link>
          和
          <Link
            href="/legal/ai-processing"
            className="ml-1 font-semibold text-blue-700 hover:text-blue-800"
          >
            AI 数据处理授权
          </Link>
          。
        </p>
      </main>
    </div>
  );
}
