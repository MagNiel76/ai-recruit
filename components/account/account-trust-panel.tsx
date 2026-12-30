"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CheckIcon } from "@/components/icons";
import {
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";
import type { AuthUser } from "@/lib/auth/types";
import { LEGAL_DOCUMENTS, LEGAL_VERSIONS } from "@/lib/legal/versions";

function formatVerifiedAt(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

export function AccountTrustPanel({ user }: { user: AuthUser }) {
  const router = useRouter();
  const [emailMessage, setEmailMessage] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [consentAcknowledged, setConsentAcknowledged] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [consentMessage, setConsentMessage] = useState<string | null>(null);
  const [isSavingConsent, setIsSavingConsent] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const allConsentsAccepted =
    user.termsAccepted &&
    user.privacyAccepted &&
    user.aiConsentGranted;

  async function handleResendVerification() {
    if (isSendingEmail) return;
    setIsSendingEmail(true);
    setEmailError(null);
    setEmailMessage(null);
    try {
      const response = await fetch("/api/auth/email/verification/resend", {
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; message?: string; alreadyVerified?: boolean }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setEmailError(
          payload && !payload.ok
            ? payload.error?.message || "验证邮件发送失败，请稍后重试。"
            : "验证邮件发送失败，请稍后重试。",
        );
        return;
      }
      setEmailMessage(
        payload.alreadyVerified
          ? "当前邮箱已经完成验证。"
          : payload.message || "验证邮件已发送，请查收并在 24 小时内确认。",
      );
      router.refresh();
    } catch {
      setEmailError("无法连接服务，请检查网络后重试。");
    } finally {
      setIsSendingEmail(false);
    }
  }

  async function handleAcceptConsents() {
    if (isSavingConsent || !consentAcknowledged) return;
    setIsSavingConsent(true);
    setConsentError(null);
    setConsentMessage(null);
    try {
      const response = await fetch("/api/auth/consents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acceptTerms: true,
          acceptPrivacy: true,
          acceptAiProcessing: true,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setConsentError(
          payload && !payload.ok
            ? payload.error?.message || "授权保存失败，请稍后重试。"
            : "授权保存失败，请稍后重试。",
        );
        return;
      }
      setConsentMessage("当前版本的协议、隐私政策和 AI 数据处理授权已保存。");
      setConsentAcknowledged(false);
      router.refresh();
    } catch {
      setConsentError("无法连接服务，请检查网络后重试。");
    } finally {
      setIsSavingConsent(false);
    }
  }

  async function handleWithdrawAiConsent() {
    if (isWithdrawing) return;
    if (
      !window.confirm(
        "确定撤回 AI 数据处理授权吗？撤回后你仍可登录、查看和删除已有数据，但无法发起新的 AI 分析、匹配、优化或面试。已有 AI 结果不会自动删除。",
      )
    ) {
      return;
    }
    setIsWithdrawing(true);
    setConsentError(null);
    setConsentMessage(null);
    try {
      const response = await fetch("/api/auth/consents/ai-processing", {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setConsentError(
          payload && !payload.ok
            ? payload.error?.message || "撤回授权失败，请稍后重试。"
            : "撤回授权失败，请稍后重试。",
        );
        return;
      }
      setConsentMessage(
        "AI 数据处理授权已撤回。已有结果保留在账号中，你可以自行删除；新的 AI 调用将被阻止。",
      );
      router.refresh();
    } catch {
      setConsentError("无法连接服务，请检查网络后重试。");
    } finally {
      setIsWithdrawing(false);
    }
  }

  return (
    <div className="mt-6 grid gap-5 xl:grid-cols-12">
      <Panel
        id="email-verification"
        className="scroll-mt-[92px] p-5 sm:p-6 xl:col-span-5"
      >
        <PanelHeader
          title="邮箱验证"
          description="验证邮箱可用于账号恢复和生产环境的 AI 访问前确认"
          action={
            <StatusBadge tone={user.emailVerifiedAt ? "emerald" : "amber"}>
              {user.emailVerifiedAt ? "已验证" : "未验证"}
            </StatusBadge>
          }
        />
        <p className="mt-4 break-all rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3 text-sm text-slate-600">
          {user.email}
        </p>
        <p className="mt-3 text-xs leading-6 text-slate-500">
          {user.emailVerifiedAt
            ? `验证时间：${formatVerifiedAt(user.emailVerifiedAt)}。`
            : user.emailVerificationRequired
              ? "当前环境要求在发起新的 AI 调用前验证邮箱。请发送验证邮件并打开其中的链接。"
              : "当前环境未强制邮箱验证，但你仍可以主动验证，以便后续找回密码和接收账号通知。"}
        </p>
        {emailMessage ? (
          <p role="status" className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs leading-5 text-emerald-900">
            {emailMessage}
          </p>
        ) : null}
        {emailError ? (
          <p role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
            {emailError}
          </p>
        ) : null}
        {!user.emailVerifiedAt ? (
          <button
            type="button"
            disabled={isSendingEmail}
            onClick={() => void handleResendVerification()}
            className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            {isSendingEmail ? "正在发送验证邮件…" : "发送验证邮件"}
          </button>
        ) : (
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3.5 py-3 text-xs leading-5 text-emerald-800">
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.5} />
            邮箱已经验证，可用于找回密码和账号安全确认。
          </p>
        )}
      </Panel>

      <Panel
        id="privacy-consent"
        className="scroll-mt-[92px] p-5 sm:p-6 xl:col-span-7"
      >
        <PanelHeader
          title="隐私与 AI 授权"
          description="授权记录按文档版本保存；撤回只停止新的 AI 处理"
          action={
            <StatusBadge tone={allConsentsAccepted ? "emerald" : "amber"}>
              {allConsentsAccepted ? "当前版本已同意" : "需要补确认"}
            </StatusBadge>
          }
        />
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {(
            [
              ["terms", user.termsAccepted],
              ["privacy", user.privacyAccepted],
              ["ai_processing", user.aiConsentGranted],
            ] as const
          ).map(([type, accepted]) => (
            <div
              key={type}
              className={`rounded-2xl border px-3.5 py-3 text-xs ${
                accepted
                  ? "border-emerald-100 bg-emerald-50/50"
                  : "border-amber-100 bg-amber-50/50"
              }`}
            >
              <p className="font-semibold text-navy-950">
                {LEGAL_DOCUMENTS[type].title}
              </p>
              <p className="mt-1 text-slate-500">
                版本 {LEGAL_VERSIONS[type]}
              </p>
              <p className={`mt-2 font-semibold ${accepted ? "text-emerald-700" : "text-amber-800"}`}>
                {accepted ? "已同意" : "未同意或已撤回"}
              </p>
              <Link
                href={LEGAL_DOCUMENTS[type].href}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900"
              >
                查看文本
              </Link>
            </div>
          ))}
        </div>

        {consentMessage ? (
          <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs leading-5 text-emerald-900">
            {consentMessage}
          </p>
        ) : null}
        {consentError ? (
          <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
            {consentError}
          </p>
        ) : null}

        {!allConsentsAccepted ? (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-3">
            <label className="flex items-start gap-2.5 text-xs leading-6 text-slate-600">
              <input
                type="checkbox"
                checked={consentAcknowledged}
                onChange={(event) => setConsentAcknowledged(event.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>
                我已完整阅读并同意当前版本的
                <Link
                  href="/legal/terms"
                  target="_blank"
                  rel="noreferrer"
                  className="mx-1 font-semibold text-blue-700 underline underline-offset-2"
                >
                  用户协议
                </Link>
                、
                <Link
                  href="/legal/privacy"
                  target="_blank"
                  rel="noreferrer"
                  className="mx-1 font-semibold text-blue-700 underline underline-offset-2"
                >
                  隐私政策
                </Link>
                和
                <Link
                  href="/legal/ai-processing"
                  target="_blank"
                  rel="noreferrer"
                  className="mx-1 font-semibold text-blue-700 underline underline-offset-2"
                >
                  AI 数据处理授权
                </Link>
                ，并理解 AI 结果需要人工复核。
              </span>
            </label>
            <button
              type="button"
              disabled={isSavingConsent || !consentAcknowledged}
              onClick={() => void handleAcceptConsents()}
              className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-navy-950 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {isSavingConsent ? "正在保存…" : "同意并保存当前版本"}
            </button>
          </div>
        ) : null}

        {user.aiConsentGranted ? (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={isWithdrawing}
              onClick={() => void handleWithdrawAiConsent()}
              className="inline-flex items-center rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            >
              {isWithdrawing ? "正在撤回…" : "撤回 AI 数据处理授权"}
            </button>
            <p className="mt-2 text-[11px] leading-5 text-slate-500">
              撤回仅阻止新的 AI 调用，不会自动删除已有简历、分析、匹配或面试记录；你可以分别删除它们或注销账号。
            </p>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
