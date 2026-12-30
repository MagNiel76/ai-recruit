import type { Metadata } from "next";
import Link from "next/link";

import { PublicActionShell } from "@/components/auth/public-action-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "重置密码",
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.trim() : "";
  return (
    <PublicActionShell
      eyebrow="RESET PASSWORD"
      title={token ? "设置新密码" : "重置链接不完整"}
      description={
        token
          ? "重置成功后，旧密码和所有已登录设备都会失效，请使用新密码重新登录。"
          : "这个链接缺少重置令牌。请重新申请找回密码邮件。"
      }
    >
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div>
          <p className="text-sm leading-6 text-slate-600">
            请重新申请找回密码邮件，或返回登录。
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/forgot-password"
              className="inline-flex items-center justify-center rounded-xl bg-navy-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
            >
              重新申请
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50/50"
            >
              返回登录
            </Link>
          </div>
        </div>
      )}
    </PublicActionShell>
  );
}
