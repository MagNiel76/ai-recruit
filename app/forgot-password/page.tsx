import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { PublicActionShell } from "@/components/auth/public-action-shell";

export const metadata: Metadata = {
  title: "找回密码",
  referrer: "no-referrer",
};

export default function ForgotPasswordPage() {
  return (
    <PublicActionShell
      eyebrow="PASSWORD RECOVERY"
      title="找回你的账号密码"
      description="输入注册邮箱，我们会发送一次性重置链接。为保护账号，系统不会在页面上透露该邮箱是否已注册。"
    >
      <ForgotPasswordForm />
    </PublicActionShell>
  );
}
