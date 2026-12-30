"use client";

import Link from "next/link";
import { useState } from "react";

import { CheckIcon } from "@/components/icons";

export function EmailVerificationPanel({ token }: { token: string }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  async function handleVerify() {
    if (isSubmitting || verified) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/email/verification/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; message?: string }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "邮箱验证失败，请重新申请验证邮件。"
            : "邮箱验证失败，请重新申请验证邮件。",
        );
        return;
      }
      setVerified(true);
      setMessage(payload.message || "邮箱验证成功。");
    } catch {
      setError("无法连接服务，请检查网络后重试。");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (verified) {
    return (
      <div>
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-900">
          <CheckIcon className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.5} />
          <p>{message}</p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/account"
            className="inline-flex items-center justify-center rounded-xl bg-navy-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
          >
            前往账号与资料
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50/50"
          >
            返回登录
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs leading-6 text-blue-900/80">
        点击下方按钮确认验证邮箱。链接只能使用一次，24 小时内有效。邮件安全扫描器打开页面不会自动消耗验证令牌。
      </div>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={isSubmitting}
        onClick={() => void handleVerify()}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
      >
        {isSubmitting ? "正在验证…" : "确认验证邮箱"}
      </button>
    </div>
  );
}
