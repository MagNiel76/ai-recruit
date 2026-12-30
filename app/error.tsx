"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // 只记录错误名称和 digest，不输出用户输入或服务端堆栈。
    console.error("[PAGE_ERROR]", error.name, error.digest ?? "no-digest");
  }, [error]);

  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center bg-[#f4f7fb] px-5 py-12"
    >
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
          页面加载遇到问题
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-navy-950">
          暂时无法打开这个页面
        </h1>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          可能是网络波动或服务暂时不可用。你已经填写的内容通常不会因此保存；请先重试，若仍失败可返回工作台。
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-navy-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
          >
            重新加载
          </button>
          <Link
            href="/"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            返回首页
          </Link>
          <Link
            href="/account"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            账号与资料
          </Link>
        </div>
      </div>
    </main>
  );
}
