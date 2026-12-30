"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ShieldCheckIcon, AlertTriangleIcon } from "@/components/workbench/resume-parser-icons";
import {
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";
import type { AuthUser } from "@/lib/auth/types";

type Feedback = {
  type: "success" | "error";
  message: string;
} | null;

function FeedbackMessage({ feedback }: { feedback: Feedback }) {
  if (!feedback) return null;
  return (
    <p
      role={feedback.type === "error" ? "alert" : "status"}
      className={`rounded-xl border px-3 py-2.5 text-xs leading-5 ${
        feedback.type === "error"
          ? "border-amber-200 bg-amber-50 text-amber-900"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      {feedback.message}
    </p>
  );
}

const inputClass =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50";

export function AccountSettings({ user }: { user: AuthUser }) {
  const router = useRouter();
  const isRecruiter = user.role === "recruiter";

  const [name, setName] = useState(user.name);
  const [title, setTitle] = useState(user.title ?? "");
  const [company, setCompany] = useState(user.company ?? "");
  const [profileFeedback, setProfileFeedback] = useState<Feedback>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [deletePassword, setDeletePassword] = useState("");
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<Feedback>(null);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSavingProfile) return;
    setProfileFeedback(null);
    const trimmedName = name.trim();
    const trimmedCompany = company.trim();
    if (!trimmedName) {
      setProfileFeedback({ type: "error", message: "请填写姓名。" });
      return;
    }
    if (isRecruiter && !trimmedCompany) {
      setProfileFeedback({
        type: "error",
        message: "招聘方账号需要填写公司或团队名称。",
      });
      return;
    }

    setIsSavingProfile(true);
    try {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          title: title.trim(),
          company: isRecruiter ? trimmedCompany : undefined,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; user: AuthUser }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setProfileFeedback({
          type: "error",
          message:
            payload && !payload.ok
              ? payload.error?.message || "个人资料保存失败，请稍后重试。"
              : "个人资料保存失败，请稍后重试。",
        });
        return;
      }
      setName(payload.user.name);
      setTitle(payload.user.title ?? "");
      setCompany(payload.user.company ?? "");
      setProfileFeedback({ type: "success", message: "个人资料已保存。" });
      router.refresh();
    } catch {
      setProfileFeedback({
        type: "error",
        message: "无法连接服务，请确认网络和服务运行状态后重试。",
      });
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isChangingPassword) return;
    setPasswordFeedback(null);
    if (!currentPassword || !newPassword) {
      setPasswordFeedback({
        type: "error",
        message: "请填写当前密码和新密码。",
      });
      return;
    }
    if (Array.from(newPassword).length < 8) {
      setPasswordFeedback({
        type: "error",
        message: "新密码至少需要 8 个字符。",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: "两次输入的新密码不一致。",
      });
      return;
    }
    if (currentPassword === newPassword) {
      setPasswordFeedback({
        type: "error",
        message: "新密码不能与当前密码相同。",
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setPasswordFeedback({
          type: "error",
          message:
            payload && !payload.ok
              ? payload.error?.message || "密码修改失败，请稍后重试。"
              : "密码修改失败，请稍后重试。",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({
        type: "success",
        message: "密码已修改，其他设备上的登录已失效。",
      });
    } catch {
      setPasswordFeedback({
        type: "error",
        message: "无法连接服务，请确认网络和服务运行状态后重试。",
      });
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDeletingAccount) return;
    setDeleteFeedback(null);
    if (!deletePassword) {
      setDeleteFeedback({
        type: "error",
        message: "请输入当前密码以确认注销账号。",
      });
      return;
    }
    if (!deleteAcknowledged) {
      setDeleteFeedback({
        type: "error",
        message: "请先确认你已了解注销后数据无法恢复。",
      });
      return;
    }
    const confirmed = window.confirm(
      `确定永久注销账号「${user.email}」吗？该账号的简历、岗位、AI 分析、匹配、面试和反馈会一并删除，无法恢复；订单、点数流水、退款和审计记录将去标识化保留。`,
    );
    if (!confirmed) return;

    setIsDeletingAccount(true);
    try {
      const response = await fetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setDeleteFeedback({
          type: "error",
          message:
            payload && !payload.ok
              ? payload.error?.message || "账号注销失败，请稍后重试。"
              : "账号注销失败，请稍后重试。",
        });
        setIsDeletingAccount(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setDeleteFeedback({
        type: "error",
        message: "无法连接服务，请确认网络和服务运行状态后重试。",
      });
      setIsDeletingAccount(false);
    }
  }

  return (
    <div className="mt-6 grid gap-5 xl:grid-cols-12">
      <Panel className="p-5 sm:p-6 xl:col-span-6">
        <PanelHeader
          title="个人资料"
          description="这些信息会显示在工作台和账号资料中"
          action={
            <StatusBadge tone="blue">
              {isRecruiter ? "招聘方" : "求职者"}
            </StatusBadge>
          }
        />
        <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
          <div>
            <span className="text-xs font-semibold text-slate-700">邮箱</span>
            <p className="mt-2 break-all rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3 text-sm text-slate-600">
              {user.email}
            </p>
            <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
              邮箱用于登录且当前不可在此页面修改。
            </p>
          </div>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">姓名</span>
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={50}
              autoComplete="name"
              disabled={isSavingProfile}
              className={inputClass}
              placeholder="真实姓名或常用称呼"
            />
          </label>
          {isRecruiter ? (
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                公司 / 团队
              </span>
              <input
                required
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                maxLength={100}
                autoComplete="organization"
                disabled={isSavingProfile}
                className={inputClass}
                placeholder="例如：星云科技招聘团队"
              />
            </label>
          ) : null}
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">
              {isRecruiter ? "职位（选填）" : "当前职位 / 求职方向（选填）"}
            </span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={60}
              autoComplete="organization-title"
              disabled={isSavingProfile}
              className={inputClass}
              placeholder={isRecruiter ? "例如：招聘负责人" : "例如：数据分析师"}
            />
          </label>
          <FeedbackMessage feedback={profileFeedback} />
          <button
            type="submit"
            disabled={isSavingProfile}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            {isSavingProfile ? "保存中…" : "保存个人资料"}
          </button>
        </form>
      </Panel>

      <Panel className="p-5 sm:p-6 xl:col-span-6">
        <PanelHeader
          title="修改密码"
          description="修改成功后，其他设备上的登录会话会失效"
          action={<StatusBadge tone="emerald">账号安全</StatusBadge>}
        />
        <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">
              当前密码
            </span>
            <input
              required
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              maxLength={72}
              disabled={isChangingPassword}
              className={inputClass}
              placeholder="输入当前密码"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">
              新密码
            </span>
            <input
              required
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              disabled={isChangingPassword}
              className={inputClass}
              placeholder="至少 8 个字符"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">
              确认新密码
            </span>
            <input
              required
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              disabled={isChangingPassword}
              className={inputClass}
              placeholder="再次输入新密码"
            />
          </label>
          <FeedbackMessage feedback={passwordFeedback} />
          <button
            type="submit"
            disabled={isChangingPassword}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-navy-950 bg-white px-4 py-3 text-sm font-semibold text-navy-950 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            {isChangingPassword ? "正在修改密码…" : "修改密码"}
          </button>
        </form>
      </Panel>

      <Panel className="border-rose-200/80 p-5 sm:p-6 xl:col-span-12">
        <PanelHeader
          title="注销账号"
          description="永久删除当前账号及全部业务数据"
          action={<StatusBadge tone="amber">不可恢复</StatusBadge>}
        />
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="rounded-2xl border border-rose-100 bg-rose-50/40 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="text-xs leading-6 text-slate-600">
                <p className="font-semibold text-rose-900">
                  注销后将删除以下个人业务数据：
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>账号资料和所有登录会话；</li>
                  <li>
                    {isRecruiter
                      ? "全部候选人、已上传简历原件、岗位、JD 与简历 AI 分析及匹配记录；"
                      : "全部简历原件、解析档案、AI 优化历史、岗位匹配历史和模拟面试记录；"}
                  </li>
                  <li>站内反馈及与当前账号关联的其他个人业务数据。</li>
                </ul>
                <p className="mt-2 text-[11px] leading-5 text-slate-500">
                  为满足财务、退款和审计要求，订单、点数流水、退款冲正与审计记录会保留去标识化副本，不再能直接关联到你的登录身份。
                </p>
                <p className="mt-2 font-medium text-rose-900">
                  删除后无法恢复，也不能通过重新注册找回了原有数据。
                </p>
              </div>
            </div>
          </div>
          <form onSubmit={handleDeleteAccount} className="space-y-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                输入当前密码确认身份
              </span>
              <input
                required
                type="password"
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                autoComplete="current-password"
                maxLength={72}
                disabled={isDeletingAccount}
                className={inputClass}
                placeholder="输入当前密码"
              />
            </label>
            <label className="flex items-start gap-2.5 text-xs leading-5 text-slate-600">
              <input
                type="checkbox"
                checked={deleteAcknowledged}
                onChange={(event) =>
                  setDeleteAcknowledged(event.target.checked)
                }
                disabled={isDeletingAccount}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>
                我已了解注销账号将永久删除个人资料、简历、分析、匹配、面试和反馈数据，且无法恢复；订单、点数流水、退款与审计将去标识化保留。
              </span>
            </label>
            <FeedbackMessage feedback={deleteFeedback} />
            <button
              type="submit"
              disabled={isDeletingAccount}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
            >
              {isDeletingAccount ? "正在注销账号…" : "永久注销账号"}
            </button>
          </form>
        </div>
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-[11px] leading-5 text-blue-900/75">
          <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          <p>
            删除操作需要当前密码和二次确认。个人业务数据会永久删除且无法恢复；
            请先导出需要保留的数据。订单、点数流水、退款与审计仅保留去标识化记录。
          </p>
        </div>
      </Panel>
    </div>
  );
}
