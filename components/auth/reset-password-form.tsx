"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export function ResetPasswordForm({ token }: { token: string }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reset, setReset] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    if (Array.from(newPassword).length < 8) {
      setError("新密码至少需要 8 个字符。");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("两次输入的新密码不一致。");
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; message?: string }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "密码重置失败，请重新申请重置链接。"
            : "密码重置失败，请重新申请重置链接。",
        );
        return;
      }
      setReset(true);
      setMessage(payload.message || "密码已重置，所有设备需要重新登录。");
    } catch {
      setError("无法连接服务，请检查网络后重试。");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (reset) {
    return (
      <div>
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm leading-6 text-emerald-900">
          {message}
        </p>
        <Link
          href="/login"
          className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-900"
        >
          使用新密码登录
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs leading-6 text-blue-900/80">
        设置新密码后，当前账号在所有设备上的登录会话都会失效。链接只能使用一次，请在 30 分钟内完成。
      </p>
      <label className="block">
        <span className="text-xs font-semibold text-slate-700">新密码</span>
        <input
          required
          type="password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          placeholder="至少 8 个字符"
          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        />
      </label>
      <label className="block">
        <span className="text-xs font-semibold text-slate-700">确认新密码</span>
        <input
          required
          type="password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          placeholder="再次输入新密码"
          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        />
      </label>
      {error ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex w-full items-center justify-center rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-900 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
      >
        {isSubmitting ? "正在重置密码…" : "设置新密码"}
      </button>
    </form>
  );
}
