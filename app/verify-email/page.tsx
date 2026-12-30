import type { Metadata } from "next";
import Link from "next/link";

import { EmailVerificationPanel } from "@/components/auth/email-verification-panel";
import { PublicActionShell } from "@/components/auth/public-action-shell";

export const metadata: Metadata = {
  title: "验证邮箱",
  referrer: "no-referrer",
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.trim() : "";
  return (
    <PublicActionShell
      eyebrow="EMAIL VERIFICATION"
      title={token ? "验证你的邮箱" : "验证链接不完整"}
      description={
        token
          ? "确认验证后，当前邮箱可用于登录、找回密码及生产环境下的 AI 功能。"
          : "这个链接缺少验证令牌。请登录后前往“账号与资料”重新发送验证邮件。"
      }
    >
      {token ? (
        <EmailVerificationPanel token={token} />
      ) : (
        <div className="text-sm leading-6 text-slate-600">
          <p>请返回登录页，或登录后在账号与资料中重新发送验证邮件。</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-xl bg-navy-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
            >
              返回登录
            </Link>
            <Link
              href="/account"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50/50"
            >
              账号与资料
            </Link>
          </div>
        </div>
      )}
    </PublicActionShell>
  );
}
