"use client";

import { useState, type FormEvent } from "react";

import type { BetaInviteRow } from "@/lib/server/invites";

const statusLabels: Record<string, string> = {
  active: "可用",
  used: "已使用",
  revoked: "已撤销",
  expired: "已过期",
};

function formatDate(value: string | null) {
  if (!value) return "无期限";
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

export function OpsInvitesPanel({
  initialInvites,
  canWrite,
}: {
  initialInvites: BetaInviteRow[];
  canWrite: boolean;
}) {
  const [invites, setInvites] = useState(initialInvites);
  const [email, setEmail] = useState("");
  const [days, setDays] = useState(14);
  const [count, setCount] = useState(1);
  const [note, setNote] = useState("");
  const [newCodes, setNewCodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const response = await fetch("/api/ops/invites");
    const payload = await response.json().catch(() => null);
    if (response.ok && payload?.ok) setInvites(payload.data);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || busy) return;
    setBusy(true);
    setError(null);
    setNewCodes([]);
    if (email.trim() && count > 1) {
      setError("绑定单个邮箱时批量数量只能为 1；批量通用邀请码请留空邮箱。");
      setBusy(false);
      return;
    }
    try {
      const response = await fetch(
        count > 1 ? "/api/ops/invites/batch" : "/api/ops/invites",
        {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          count > 1
            ? {
                count,
                expiresInDays: days,
                note: note.trim() || undefined,
              }
            : {
                email: email.trim() || undefined,
                expiresInDays: days,
                note: note.trim() || undefined,
              },
        ),
      },
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setError(payload?.error?.message ?? "创建失败，请稍后重试。");
        return;
      }
      setNewCodes(
        count > 1
          ? payload.data.invites.map((item: { code: string }) => item.code)
          : [payload.data.code],
      );
      setEmail("");
      setNote("");
      await refresh();
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    if (!canWrite || busy) return;
    if (!window.confirm("确认撤销这个邀请码？撤销后无法再用于注册。")) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/ops/invites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "revoke" }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setError(payload?.error?.message ?? "撤销失败，请稍后重试。");
        return;
      }
      await refresh();
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-navy-950">
            内测邀请码
          </h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            仅保存邀请码的 SHA-256；明文只在创建时显示一次。可绑定邮箱、设置有效期，注册成功后自动置为已使用。
          </p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-800">
          当前 {invites.length} 条
        </span>
      </div>

      {newCodes.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4">
          <p className="text-xs font-semibold text-emerald-900">
            已创建 {newCodes.length} 个邀请码，请立即复制并通过可信渠道发给用户：
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {newCodes.map((code) => (
              <code
                key={code}
                className="break-all rounded-xl bg-white px-3 py-3 font-mono text-base font-semibold tracking-wider text-navy-950"
              >
                {code}
              </code>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-emerald-800">
            关闭或刷新页面后不会再显示完整邀请码。
          </p>
        </div>
      ) : null}

      {canWrite ? (
        <form onSubmit={create} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_74px_100px_minmax(0,1fr)_auto]">
          <label className="text-[11px] text-slate-500">
            绑定邮箱（可选）
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="留空表示任何邮箱可用"
              className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700"
            />
          </label>
          <label className="text-[11px] text-slate-500">
            数量
            <input
              type="number"
              min={1}
              max={100}
              value={count}
              onChange={(event) =>
                setCount(Math.max(1, Math.min(100, Number(event.target.value) || 1)))
              }
              className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700"
            />
          </label>
          <label className="text-[11px] text-slate-500">
            有效期
            <select
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
              className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
            >
              <option value={7}>7 天</option>
              <option value={14}>14 天</option>
              <option value={30}>30 天</option>
              <option value={90}>90 天</option>
            </select>
          </label>
          <label className="text-[11px] text-slate-500">
            备注（可选）
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={300}
              placeholder="例如：首批受邀设计师"
              className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="self-end rounded-xl bg-navy-950 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
          >
            {busy ? "处理中…" : "生成邀请码"}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-[11px] text-slate-500">
          当前为只读角色，不能创建或撤销邀请码。
        </p>
      )}

      {error ? (
        <p className="mt-2 text-xs font-medium text-rose-700">{error}</p>
      ) : null}

      <div className="mt-4 max-h-72 overflow-y-auto rounded-2xl border border-slate-200">
        {invites.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-slate-500">
            还没有邀请码。
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-start justify-between gap-3 px-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-700">
                    {invite.codePrefix}••••••••{" "}
                    <span className="font-normal text-slate-500">
                      {invite.email ?? "不限制邮箱"}
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {statusLabels[invite.status] ?? invite.status} · 到期{" "}
                    {formatDate(invite.expiresAt)}
                    {invite.note ? ` · ${invite.note}` : ""}
                  </p>
                </div>
                {canWrite && invite.status === "active" ? (
                  <button
                    type="button"
                    onClick={() => revoke(invite.id)}
                    disabled={busy}
                    className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                  >
                    撤销
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
