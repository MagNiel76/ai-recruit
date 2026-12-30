"use client";

import { useState, type FormEvent } from "react";

import { Panel, PanelHeader, StatusBadge } from "@/components/workbench/ui";

const inputClass =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50";

export function AccountMfaPanel({ enabled }: { enabled: boolean }) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauthUri, setOtpauthUri] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isEnabled, setIsEnabled] = useState(enabled);

  async function post(path: string, body: Record<string, unknown>) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.error?.message ?? "请求失败，请稍后重试。");
    }
    return payload.data;
  }

  async function startSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const data = await post("/api/auth/mfa/setup", { password });
      setSecret(data.secret);
      setOtpauthUri(data.otpauthUri);
      setPassword("");
      setMessage("请把密钥添加到支持 TOTP 的验证器，然后输入 6 位验证码完成启用。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "MFA 设置失败。");
    } finally {
      setBusy(false);
    }
  }

  async function enableMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !/^\d{6}$/.test(code.trim())) {
      if (!busy) setError("请输入 6 位动态验证码。");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await post("/api/auth/mfa/enable", { code: code.trim() });
      setIsEnabled(true);
      setRecoveryCodes(data.recoveryCodes ?? []);
      setSecret(null);
      setOtpauthUri(null);
      setCode("");
      setMessage("MFA 已启用。请立即保存下方恢复码，恢复码只显示一次。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "MFA 启用失败。");
    } finally {
      setBusy(false);
    }
  }

  async function disableMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !password || !code) return;
    setBusy(true);
    setError(null);
    try {
      await post("/api/auth/mfa/disable", { password, code: code.trim() });
      setIsEnabled(false);
      setPassword("");
      setCode("");
      setRecoveryCodes([]);
      setMessage("MFA 已关闭。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "MFA 关闭失败。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="mt-6 p-5 sm:p-6">
      <PanelHeader
        title="管理员二次认证（MFA）"
        description="运营后台敏感操作需要管理员账号启用 TOTP；生产环境默认强制要求启用。"
        action={
          <StatusBadge tone={isEnabled ? "emerald" : "amber"}>
            {isEnabled ? "已启用" : "未启用"}
          </StatusBadge>
        }
      />
      <div className="mt-5 space-y-4 text-xs leading-6 text-slate-600">
        <p>
          使用任意支持 TOTP 的验证器（如系统验证器或密码管理器）添加密钥。
          本页面不会显示或保存明文密钥到浏览器存储。
        </p>
        {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">{error}</p> : null}
        {message ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">{message}</p> : null}

        {!isEnabled && !secret ? (
          <form onSubmit={startSetup} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1">
              <span className="font-semibold text-slate-700">当前密码确认身份</span>
              <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} autoComplete="current-password" />
            </label>
            <button type="submit" disabled={busy} className="rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {busy ? "生成中…" : "开始启用 MFA"}
            </button>
          </form>
        ) : null}

        {secret ? (
          <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
            <p className="font-semibold text-navy-950">手动添加密钥</p>
            <code className="mt-2 block break-all rounded-lg bg-white px-3 py-2 text-xs text-blue-900">{secret}</code>
            {otpauthUri ? <p className="mt-2 break-all text-[11px] text-slate-500">{otpauthUri}</p> : null}
            <form onSubmit={enableMfa} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex-1">
                <span className="font-semibold text-slate-700">验证器中的 6 位验证码</span>
                <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} className={inputClass} />
              </label>
              <button type="submit" disabled={busy} className="rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
                {busy ? "验证中…" : "确认启用"}
              </button>
            </form>
          </div>
        ) : null}

        {recoveryCodes.length > 0 ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="font-semibold text-amber-900">一次性恢复码（只显示一次）</p>
            <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-sm text-amber-950 sm:grid-cols-4">
              {recoveryCodes.map((item) => <code key={item}>{item}</code>)}
            </div>
          </div>
        ) : null}

        {isEnabled ? (
          <form onSubmit={disableMfa} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-slate-700">关闭 MFA</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span>当前密码</span>
                <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} autoComplete="current-password" />
              </label>
              <label>
                <span>动态验证码或恢复码</span>
                <input required value={code} onChange={(event) => setCode(event.target.value)} className={inputClass} autoComplete="one-time-code" />
              </label>
            </div>
            <button type="submit" disabled={busy} className="rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-700 disabled:opacity-60">
              {busy ? "处理中…" : "关闭 MFA"}
            </button>
          </form>
        ) : null}
      </div>
    </Panel>
  );
}
