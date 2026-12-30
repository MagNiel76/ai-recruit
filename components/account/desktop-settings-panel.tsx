"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Panel, PanelHeader, StatusBadge } from "@/components/workbench/ui";

type DesktopStatus = {
  version: string;
  dataRoot: string;
  apiKey: {
    configured: boolean;
    storageAvailable: boolean;
    updatedAt: string | null;
  };
  acl: {
    ok: boolean;
    skipped?: boolean;
    user?: string;
    broadAccess?: boolean;
    error?: string;
  } | null;
};

const inputClass =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50";

export function DesktopSettingsPanel() {
  const [bridgeAvailable, setBridgeAvailable] = useState(false);
  const [status, setStatus] = useState<DesktopStatus | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const bridge = window.aiRecruitDesktop;
    if (!bridge) return;
    setBridgeAvailable(true);
    void bridge
      .getStatus()
      .then((next) => setStatus(next))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "无法读取桌面状态。"));
  }, []);

  if (!bridgeAvailable) return null;

  async function saveKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !apiKey.trim()) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await window.aiRecruitDesktop!.setApiKey(apiKey);
      setApiKey("");
      setStatus((current) => (current ? { ...current, apiKey: result.apiKey } : current));
      setMessage("API Key 已加密保存，本地服务已重启，页面即将刷新。");
      setTimeout(() => window.location.reload(), 700);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "API Key 保存失败。");
    } finally {
      setBusy(false);
    }
  }

  async function clearKey() {
    if (busy || !window.confirm("确认清除本机保存的 DeepSeek API Key？AI 功能将停止工作，直到重新配置。")) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await window.aiRecruitDesktop!.clearApiKey();
      setStatus((current) => (current ? { ...current, apiKey: result.apiKey } : current));
      setMessage("API Key 已清除，本地服务已重启。");
      setTimeout(() => window.location.reload(), 700);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "API Key 清除失败。");
    } finally {
      setBusy(false);
    }
  }

  async function backupData() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await window.aiRecruitDesktop!.backupData();
      if (!result.ok) {
        if (!result.canceled) setError(result.message ?? "备份失败。");
      } else {
        setMessage(result.message ?? "备份完成。");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "备份失败。");
    } finally {
      setBusy(false);
    }
  }

  async function restoreData() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await window.aiRecruitDesktop!.restoreData();
      if (!result.ok) {
        if (!result.canceled) setError(result.message ?? "恢复失败。");
      } else {
        setMessage(result.message ?? "恢复成功，页面即将刷新。");
        setTimeout(() => window.location.reload(), 1000);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "恢复失败。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="mt-6 p-5 sm:p-6">
      <PanelHeader
        title="桌面版：DeepSeek 与本地数据"
        description="仅 Windows 桌面版显示。API Key 只由本地后端读取，不进入网页、日志或备份。"
        action={
          <StatusBadge tone={status?.apiKey.configured ? "emerald" : "amber"}>
            {status?.apiKey.configured ? "AI 已配置" : "AI 未配置"}
          </StatusBadge>
        }
      />
      <div className="mt-5 space-y-5 text-xs leading-6 text-slate-600">
        <div className="rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-blue-900/85">
          AI 调用费用由 <strong>你自己的 DeepSeek 账户</strong>承担，AI Recruit 不代付、不转售 Key，安装包内不包含任何 Key。
          本地仍记录 Token、估算费用和预算保护，用于统计与防止异常消耗。
        </div>
        {error ? (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
            {error}
          </p>
        ) : null}
        {message ? (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
            {message}
          </p>
        ) : null}

        <form onSubmit={saveKey} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
          <p className="font-semibold text-slate-700">DeepSeek API Key</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {status?.apiKey.configured
              ? `已配置（最近更新 ${status.apiKey.updatedAt ? new Date(status.apiKey.updatedAt).toLocaleString("zh-CN") : "未知"}）。`
              : "尚未配置。配置后才能使用真实的 AI 简历诊断、优化、匹配和模拟面试。"}
            {status && !status.apiKey.storageAvailable
              ? " 当前系统安全存储不可用，无法安全保存 Key。"
              : ""}
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1">
              <span className="font-semibold text-slate-700">输入新的 API Key</span>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                disabled={busy || !status?.apiKey.storageAvailable}
                className={inputClass}
                placeholder="sk-..."
              />
            </label>
            <button
              type="submit"
              disabled={busy || !apiKey.trim() || !status?.apiKey.storageAvailable}
              className="rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "正在保存并重启本地服务…" : "加密保存并生效"}
            </button>
          </div>
          {status?.apiKey.configured ? (
            <button
              type="button"
              onClick={() => void clearKey()}
              disabled={busy}
              className="mt-3 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-700 disabled:opacity-60"
            >
              清除已保存的 API Key
            </button>
          ) : null}
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="font-semibold text-slate-700">本地数据备份、恢复与迁移</p>
          <p className="mt-1 text-[11px] leading-5 text-slate-500">
            备份文件包含全部本机账号、简历文本、AI 结果与财务/审计记录（不包含 API Key），请妥善保管。
            恢复前系统会自动保存当前数据的安全备份；换电脑时在新电脑安装后选择恢复即可迁移数据。
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void backupData()}
              disabled={busy}
              className="rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-xs font-semibold text-blue-700 disabled:opacity-60"
            >
              备份本地数据
            </button>
            <button
              type="button"
              onClick={() => void restoreData()}
              disabled={busy}
              className="rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-xs font-semibold text-amber-700 disabled:opacity-60"
            >
              从备份恢复
            </button>
          </div>
        </div>

        <div className="grid gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-[11px] text-slate-500 sm:grid-cols-2">
          <p>版本：{status?.version ?? "读取中…"}</p>
          <p>数据目录：{status?.dataRoot ?? "读取中…"}</p>
          <p>
            本地服务：仅 127.0.0.1；数据库：独立本地 PostgreSQL。
          </p>
          <p>
            数据目录权限：
            {status?.acl?.ok
              ? "已检查：当前用户可访问，未发现广泛继承"
              : "已检查：当前账号可访问，存在需复核项（请查看日志目录）"}。
          </p>
        </div>
      </div>
    </Panel>
  );
}
