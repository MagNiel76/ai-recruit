"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type {
  OpsAuditRow,
  OpsFeedbackRow,
  OpsOverview,
  OpsUserRow,
} from "@/lib/server/ops-data";
import type { BetaInviteRow } from "@/lib/server/invites";
import type { BillingOrder } from "@/lib/server/orders";
import { OpsInvitesPanel } from "@/components/ops/ops-invites-panel";
import { OpsOrdersPanel } from "@/components/ops/ops-orders-panel";
import { OpsPricingPanel } from "@/components/ops/ops-pricing-panel";
import type { PriceVersionRow } from "@/lib/server/ai-price-store";

const categoryLabels: Record<string, string> = {
  bug: "问题反馈",
  experience: "体验建议",
  feature: "功能需求",
  privacy: "隐私与数据",
  other: "其他",
};

const statusLabels: Record<string, string> = {
  new: "待处理",
  triaged: "已归类",
  planned: "已排期",
  resolved: "已解决",
  closed: "已关闭",
};

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

function money(value: number) {
  return `¥${value.toFixed(2)}`;
}

function FeedbackAdminRow({
  row,
  canWrite,
}: {
  row: OpsFeedbackRow;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(row.status);
  const [note, setNote] = useState(row.adminNote ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function save() {
    if (!canWrite || isSaving) return;
    setIsSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/ops/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, status, adminNote: note }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setMessage(payload?.error?.message ?? "保存失败，请稍后重试。");
        return;
      }
      setMessage("已保存");
      router.refresh();
    } catch {
      setMessage("无法连接服务，请稍后重试。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-navy-950">
            {categoryLabels[row.category] ?? row.category}
            {row.rating ? ` · ${row.rating}/5 分` : ""} ·{" "}
            {row.role === "recruiter" ? "招聘方" : "求职者"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {formatDateTime(row.createdAt)} ·{" "}
            {row.userEmail ? row.userEmail : "账号已注销/未知"}
            {row.pagePath ? ` · ${row.pagePath}` : ""}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
          {statusLabels[row.status] ?? row.status}
        </span>
      </div>
      <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-6 text-slate-700">
        {row.message}
      </p>
      {row.contactEmail ? (
        <p className="mt-2 text-[11px] text-slate-500">
          用户同意联系：{row.contactEmail}
        </p>
      ) : null}
      {canWrite ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="block text-[11px] text-slate-500">
            状态
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700"
            >
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="block flex-1 text-[11px] text-slate-500">
            内部备注
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={1000}
              className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700"
              placeholder="仅运营可见，不要填写与处理无关的敏感信息"
            />
          </label>
          <button
            type="button"
            onClick={save}
            disabled={isSaving}
            className="rounded-xl bg-navy-950 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
          >
            {isSaving ? "保存中…" : "保存处理"}
          </button>
          {message ? (
            <span className="text-[11px] text-slate-500">{message}</span>
          ) : null}
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-slate-500">
          当前为只读支持角色。
        </p>
      )}
    </li>
  );
}

export function OpsConsole({
  overview,
  initialUsers,
  initialFeedback,
  audit,
  initialInvites,
  initialOrders,
  initialPrices,
  adminRole,
  user,
}: {
  overview: OpsOverview;
  initialUsers: OpsUserRow[];
  initialFeedback: OpsFeedbackRow[];
  audit: OpsAuditRow[];
  initialInvites: BetaInviteRow[];
  initialOrders: BillingOrder[];
  initialPrices: PriceVersionRow[];
  adminRole: "owner" | "admin" | "support";
  user: { name: string; email: string; workspaceHref: string };
}) {
  const router = useRouter();
  const canWrite = adminRole !== "support";
  const [users, setUsers] = useState(initialUsers);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState<OpsUserRow | null>(
    initialUsers[0] ?? null,
  );
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [creditMessage, setCreditMessage] = useState<string | null>(null);
  const [creditError, setCreditError] = useState<string | null>(null);
  const [isAdjusting, setIsAdjusting] = useState(false);
  const netRevenue30d =
    overview.orders.paidRevenue30dCny - overview.orders.refunded30dCny;
  const margin30d = netRevenue30d - overview.ai.estimatedCostCny30d;

  async function searchUsers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearching(true);
    try {
      const response = await fetch(
        `/api/ops/users?q=${encodeURIComponent(query.trim())}`,
      );
      const payload = await response.json().catch(() => null);
      if (response.ok && payload?.ok) {
        setUsers(payload.data);
      }
    } finally {
      setSearching(false);
    }
  }

  async function adjustCredits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUser || isAdjusting) return;
    setCreditMessage(null);
    setCreditError(null);
    const numeric = Number(points);
    if (!Number.isInteger(numeric) || numeric === 0) {
      setCreditError("请输入非零整数点数；正数为发放，负数为扣减。");
      return;
    }
    if (reason.trim().length < 2) {
      setCreditError("请填写调整原因，至少 2 个字符。");
      return;
    }
    setIsAdjusting(true);
    try {
      const response = await fetch("/api/ops/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUser.id,
          points: numeric,
          reason: reason.trim(),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setCreditError(payload?.error?.message ?? "调整失败，请稍后重试。");
        return;
      }
      setCreditMessage(
        `已为 ${selectedUser.email} ${numeric > 0 ? "发放" : "扣减"} ${Math.abs(numeric)} 点。`,
      );
      setPoints("");
      setReason("");
      router.refresh();
      const refreshed = await fetch(
        `/api/ops/users?q=${encodeURIComponent(selectedUser.email)}`,
      );
      const refreshedPayload = await refreshed.json().catch(() => null);
      if (refreshed.ok && refreshedPayload?.ok) {
        setUsers(refreshedPayload.data);
        const next = (refreshedPayload.data as OpsUserRow[]).find(
          (item) => item.id === selectedUser.id,
        );
        if (next) setSelectedUser(next);
      }
    } catch {
      setCreditError("无法连接服务，请稍后重试。");
    } finally {
      setIsAdjusting(false);
    }
  }

  const cards = [
    {
      label: "注册用户",
      value: overview.users.total,
      hint: `求职者 ${overview.users.seekers} · 招聘方 ${overview.users.recruiters}`,
    },
    {
      label: "已验证邮箱",
      value: overview.users.verified,
      hint: `近 7 天新增 ${overview.users.newLast7Days}`,
    },
    {
      label: "近 30 天 AI 调用",
      value: overview.ai.calls30d,
      hint: `成功 ${overview.ai.successfulCalls30d} · 失败尝试 ${overview.ai.failedAttempts30d}`,
    },
    {
      label: "近 30 天 AI 估算成本",
      value: money(overview.ai.estimatedCostCny30d),
      hint: `已结算 ${overview.ai.settledPoints30d} 点`,
    },
    {
      label: "未使用点数",
      value: overview.credits.outstandingPoints,
      hint: `近 30 天发放 ${overview.credits.grantedPoints30d} 点`,
    },
    {
      label: "累计人工到账",
      value: money(overview.orders.paidRevenueCny),
      hint: `待确认订单 ${overview.orders.pendingCount}`,
    },
    {
      label: "近 30 天净到账",
      value: money(netRevenue30d),
      hint: `已退 ${money(overview.orders.refunded30dCny)} · 尚未扣除退款的其他期间`,
    },
    {
      label: "近 30 天估算毛利",
      value: money(margin30d),
      hint: "净到账 − 估算 AI 成本；非正式财务报表",
    },
  ];

  return (
    <div className="min-h-screen bg-[#f4f7fb] px-4 py-6 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-[1500px]">
        <header className="flex flex-wrap items-start justify-between gap-3 rounded-3xl bg-navy-950 px-5 py-5 text-white sm:px-7">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
              AI RECRUIT · OPS
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">
              运营后台
            </h1>
            <p className="mt-2 text-xs text-blue-100/75">
              {user.name} · {user.email} · 角色：{adminRole}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={user.workspaceHref}
              className="rounded-full border border-white/20 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              返回工作台
            </Link>
            <Link
              href="/account"
              className="rounded-full border border-white/20 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              账号与资料
            </Link>
          </div>
        </header>

        <div className="mt-5 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <section
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_14px_40px_-35px_rgba(6,22,46,0.4)]"
            >
              <p className="text-xs text-slate-500">{card.label}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-navy-950">
                {card.value}
              </p>
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                {card.hint}
              </p>
            </section>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <section className="rounded-3xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-navy-950">
              用户与点数调整
            </h2>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              只为内测/售后发放或纠错使用。每次调整都会写入不可篡改的流水和审计记录。
            </p>
            <form onSubmit={searchUsers} className="mt-4 flex gap-2">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="按邮箱或姓名搜索"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none focus:border-blue-400"
              />
              <button
                type="submit"
                disabled={searching}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                {searching ? "搜索中…" : "搜索"}
              </button>
            </form>
            <div className="mt-4 max-h-80 overflow-y-auto rounded-2xl border border-slate-200">
              {users.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-500">
                  没有匹配的用户。
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {users.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedUser(item)}
                        className={`flex w-full items-start justify-between gap-3 px-3 py-3 text-left text-xs transition-colors hover:bg-slate-50 ${
                          selectedUser?.id === item.id ? "bg-blue-50/70" : ""
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-slate-700">
                            {item.email}
                          </span>
                          <span className="mt-1 block text-[11px] text-slate-500">
                            {item.name} ·{" "}
                            {item.role === "recruiter" ? "招聘方" : "求职者"} ·{" "}
                            {item.emailVerifiedAt ? "已验证" : "未验证"}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-semibold text-blue-800">
                            {item.balance} 点
                          </span>
                          <span className="mt-1 block text-[10px] text-slate-500">
                            点击选择
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {selectedUser ? (
              <form onSubmit={adjustCredits} className="mt-4 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs text-slate-600">
                  当前选择：<span className="font-semibold text-navy-950">{selectedUser.email}</span>
                  （余额 {selectedUser.balance} 点）
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[110px_minmax(0,1fr)]">
                  <input
                    type="number"
                    step={1}
                    value={points}
                    onChange={(event) => setPoints(event.target.value)}
                    placeholder="点数 ±"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-blue-400"
                  />
                  <input
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={200}
                    placeholder="调整原因（必填）"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-blue-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!canWrite || isAdjusting}
                  className="mt-3 rounded-xl bg-navy-950 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAdjusting ? "提交中…" : "提交调整"}
                </button>
                {!canWrite ? (
                  <span className="ml-2 text-[11px] text-slate-500">
                    只读角色不能调整点数。
                  </span>
                ) : null}
                {creditMessage ? (
                  <p className="mt-2 text-xs font-medium text-emerald-700">
                    {creditMessage}
                  </p>
                ) : null}
                {creditError ? (
                  <p className="mt-2 text-xs font-medium text-rose-700">
                    {creditError}
                  </p>
                ) : null}
              </form>
            ) : null}
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-navy-950">
              内测反馈与运营动态
            </h2>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              共 {overview.feedback.total} 条反馈，待处理 {overview.feedback.newCount} 条
              {overview.feedback.averageRating !== null
                ? `，平均评分 ${overview.feedback.averageRating.toFixed(1)}/5`
                : ""}
            。反馈默认不包含简历、JD 或面试回答原文。
            </p>
            <div className="mt-4 max-h-[520px] space-y-3 overflow-y-auto pr-1">
              {initialFeedback.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-500">
                  还没有用户反馈。
                </p>
              ) : (
                initialFeedback.map((row) => (
                  <FeedbackAdminRow
                    key={row.id}
                    row={row}
                    canWrite={canWrite}
                  />
                ))
              )}
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold text-slate-700">
                最近运营审计
              </h3>
              {audit.length === 0 ? (
                <p className="mt-2 text-[11px] text-slate-500">暂无审计记录。</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {audit.slice(0, 12).map((item) => (
                    <li key={item.id} className="text-[11px] leading-5 text-slate-500">
                      {formatDateTime(item.createdAt)} · {item.action}
                      {item.targetType ? ` · ${item.targetType}` : ""}
                      {item.actorRole ? ` · ${item.actorRole}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        <p className="mt-5 text-[11px] leading-6 text-slate-500">
          本页为邀请制内测的运营工具，不面向普通用户公开。在线支付尚未接入；人工到账、退款和发票流程需在商户与法务确认后补齐。
        </p>

        <OpsInvitesPanel
          initialInvites={initialInvites}
          canWrite={canWrite}
        />
        <OpsOrdersPanel
          initialOrders={initialOrders}
          users={users}
          canWrite={canWrite}
        />
        <OpsPricingPanel initialVersions={initialPrices} canWrite={canWrite} />
      </div>
    </div>
  );
}
