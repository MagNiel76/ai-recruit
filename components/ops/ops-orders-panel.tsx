"use client";

import { useEffect, useState, type FormEvent } from "react";

import type { BillingOrder } from "@/lib/server/orders";
import type { OpsUserRow } from "@/lib/server/ops-data";

const statusLabels: Record<string, string> = {
  pending_payment: "待确认到账",
  paid: "已到账",
  partially_refunded: "部分退款",
  cancelled: "已取消",
  refunded: "已退款",
  failed: "支付失败",
};

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

function money(cents: number) {
  return `¥${(cents / 100).toFixed(2)}`;
}

export function OpsOrdersPanel({
  initialOrders,
  users,
  canWrite,
}: {
  initialOrders: BillingOrder[];
  users: OpsUserRow[];
  canWrite: boolean;
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [userId, setUserId] = useState(users[0]?.id ?? "");
  const [points, setPoints] = useState("10");
  const [amountYuan, setAmountYuan] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId || !users.some((user) => user.id === userId)) {
      setUserId(users[0]?.id ?? "");
    }
  }, [users, userId]);

  async function refreshOrders() {
    const response = await fetch("/api/ops/orders");
    const payload = await response.json().catch(() => null);
    if (response.ok && payload?.ok) setOrders(payload.data);
  }

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || busy) return;
    setMessage(null);
    setError(null);
    const numericPoints = Number(points);
    if (!Number.isInteger(numericPoints) || numericPoints <= 0) {
      setError("点数包点数必须是正整数。");
      return;
    }
    const numericYuan = amountYuan.trim() === "" ? 0 : Number(amountYuan);
    if (!Number.isFinite(numericYuan) || numericYuan < 0) {
      setError("订单金额不能为负数或非数字。");
      return;
    }
    if (!userId) {
      setError("请选择用户。");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/ops/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          points: numericPoints,
          amountCents: Math.round(numericYuan * 100),
          note: note.trim() || undefined,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setError(payload?.error?.message ?? "订单创建失败，请稍后重试。");
        return;
      }
      setMessage(`已创建待确认订单 ${payload.data.orderNo}。`);
      setNote("");
      await refreshOrders();
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  async function updateOrder(
    order: BillingOrder,
    action: "confirm" | "refund" | "reverse" | "cancel" | "fail",
  ) {
    if (!canWrite || busy) return;
    setMessage(null);
    setError(null);
    let paymentRef: string | null = null;
    let reason: string | null = null;
    let refundPoints: number | null = null;
    let refundAmountCents: number | null = null;
    let idempotencyKey: string | null = null;
    if (action === "confirm") {
      const value = window.prompt(
        `确认已收到订单 ${order.orderNo} 的人工付款？\n请输入到账凭证/流水号（可留空）：`,
      );
      if (value === null) return;
      paymentRef = value.trim() || null;
    } else if (action === "cancel" || action === "fail") {
      const label = action === "cancel" ? "取消" : "标记支付失败";
      const value = window.prompt(`请输入${label}原因（至少 2 个字符）：`);
      if (value === null) return;
      if (value.trim().length < 2) {
        setError(`${label}原因至少需要 2 个字符。`);
        return;
      }
      reason = value.trim();
    } else if (action === "reverse") {
      if (
        !window.confirm(
          `确定对订单 ${order.orderNo} 执行冲正？将回收全部未退点数和剩余金额。`,
        )
      ) {
        return;
      }
      const value = window.prompt("请输入冲正原因（至少 2 个字符）：");
      if (value === null) return;
      if (value.trim().length < 2) {
        setError("冲正原因至少需要 2 个字符。");
        return;
      }
      reason = value.trim();
      idempotencyKey = crypto.randomUUID();
    } else {
      const totalPoints = order.points ?? 0;
      const remainingPoints = totalPoints - order.refundedPoints;
      const remainingAmount = order.amountCents - order.refundedAmountCents;
      const pointValue = window.prompt(
        `退款订单 ${order.orderNo}\n可退点数：${remainingPoints}，可退金额：${money(remainingAmount)}\n请输入本次退款点数：`,
        String(remainingPoints),
      );
      if (pointValue === null) return;
      const amountValue = window.prompt(
        "请输入本次退款金额（元）：",
        (remainingAmount / 100).toFixed(2),
      );
      if (amountValue === null) return;
      const value = window.prompt(
        "请输入退款原因（至少 2 个字符）：",
      );
      if (value === null) return;
      const parsedPoints = Number(pointValue);
      const parsedAmount = Math.round(Number(amountValue) * 100);
      if (
        !Number.isInteger(parsedPoints) ||
        !Number.isInteger(parsedAmount) ||
        parsedPoints < 1 ||
        parsedAmount < 0
      ) {
        setError("退款点数和金额必须是有效数字。");
        return;
      }
      if (value.trim().length < 2) {
        setError("退款原因至少需要 2 个字符。");
        return;
      }
      reason = value.trim();
      if (
        parsedPoints === remainingPoints &&
        parsedAmount === remainingAmount
      ) {
        refundPoints = null;
        refundAmountCents = null;
      } else {
        refundPoints = parsedPoints;
        refundAmountCents = parsedAmount;
      }
      idempotencyKey = crypto.randomUUID();
    }
    setBusy(true);
    try {
      const response = await fetch("/api/ops/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: order.id,
          action,
          paymentRef,
          reason,
          points: refundPoints,
          amountCents: refundAmountCents,
          idempotencyKey,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setError(payload?.error?.message ?? "订单操作失败，请稍后重试。");
        return;
      }
      const actionMessage: Record<string, string> = {
        confirm: `订单 ${order.orderNo} 已确认到账并入账点数。`,
        refund: `订单 ${order.orderNo} 已退款并回收未使用点数。`,
        reverse: `订单 ${order.orderNo} 已冲正并回收未使用点数。`,
        cancel: `订单 ${order.orderNo} 已取消。`,
        fail: `订单 ${order.orderNo} 已标记为支付失败。`,
      };
      setMessage(actionMessage[action] ?? "订单操作成功。");
      await refreshOrders();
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
            人工订单与退款（离线）
          </h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            运营先创建待确认订单，在线下实际收到款项后再确认到账。确认后才会发放付费点数；系统不会伪造在线支付成功。支持取消、支付失败、部分/全额退款与冲正；退款点数不得超过对应批次的未使用点数。
          </p>
        </div>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800">
          在线支付未接入
        </span>
      </div>

      {canWrite ? (
        <form onSubmit={createOrder} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.1fr)_90px_110px_minmax(0,1fr)_auto]">
          <label className="text-[11px] text-slate-500">
            用户
            <select
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
            >
              {users.length === 0 ? <option value="">暂无可选用户</option> : null}
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.email}（{user.name}）
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-slate-500">
            点数
            <input
              type="number"
              min={1}
              step={1}
              value={points}
              onChange={(event) => setPoints(event.target.value)}
              className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700"
            />
          </label>
          <label className="text-[11px] text-slate-500">
            金额（元）
            <input
              type="number"
              min={0}
              step="0.01"
              value={amountYuan}
              onChange={(event) => setAmountYuan(event.target.value)}
              placeholder="0.00"
              className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700"
            />
          </label>
          <label className="text-[11px] text-slate-500">
            备注（可选）
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              placeholder="例如：线下转账/内测补偿"
              className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700"
            />
          </label>
          <button
            type="submit"
            disabled={busy || users.length === 0}
            className="self-end rounded-xl bg-navy-950 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "处理中…" : "创建订单"}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-[11px] text-slate-500">
          当前为只读角色，不能创建、确认或退款订单。
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="mt-2 text-xs font-medium text-emerald-700">
          {message}
        </p>
      ) : null}

      <div className="mt-4 max-h-80 overflow-y-auto rounded-2xl border border-slate-200">
        {orders.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-slate-500">
            还没有人工订单。
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-start justify-between gap-3 px-3 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-700">
                    {order.orderNo} · {order.userEmail ?? "已注销用户"}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {statusLabels[order.status] ?? order.status} · {order.points ?? 0} 点 ·{" "}
                    {money(order.amountCents)} · 创建 {formatDate(order.createdAt)}
                    {order.paymentRef ? ` · 凭证 ${order.paymentRef}` : ""}
                    {order.refundedPoints > 0
                      ? ` · 已退 ${order.refundedPoints} 点 / ${money(order.refundedAmountCents)}`
                      : ""}
                    {order.note ? ` · ${order.note}` : ""}
                  </p>
                </div>
                {canWrite ? (
                  <div className="flex shrink-0 gap-2">
                    {order.status === "pending_payment" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateOrder(order, "confirm")}
                        className="rounded-lg bg-navy-950 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
                      >
                        确认到账
                      </button>
                    ) : null}
                    {order.status === "pending_payment" ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void updateOrder(order, "cancel")}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void updateOrder(order, "fail")}
                          className="rounded-lg border border-amber-200 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-60"
                        >
                          支付失败
                        </button>
                      </>
                    ) : null}
                    {order.status === "paid" ||
                    order.status === "partially_refunded" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateOrder(order, "refund")}
                        className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                      >
                        {order.status === "paid" ? "退款" : "继续退款"}
                      </button>
                    ) : null}
                    {order.status === "paid" ||
                    order.status === "partially_refunded" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateOrder(order, "reverse")}
                        className="rounded-lg border border-amber-200 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-60"
                      >
                        冲正
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
