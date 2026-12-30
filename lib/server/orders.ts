if (typeof window !== "undefined") {
  throw new Error("订单模块不能在浏览器中运行。");
}

import { createHash, randomBytes, randomUUID } from "node:crypto";

import { query, withTransaction } from "./db";
import { recordProductEvent } from "./events";
import { ApiError } from "./http";

export type BillingOrder = {
  id: string;
  orderNo: string;
  userId: string | null;
  userEmail: string | null;
  points: number | null;
  amountCents: number;
  status:
    | "pending_payment"
    | "paid"
    | "partially_refunded"
    | "refunded"
    | "cancelled"
    | "failed";
  paymentMethod: string;
  paymentRef: string | null;
  note: string | null;
  paidAt: string | null;
  refundedPoints: number;
  refundedAmountCents: number;
  cancelledAt: string | null;
  failedAt: string | null;
  lastRefundAt: string | null;
  lastReversedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type OrderRow = {
  id: string;
  order_no: string;
  user_id: string | null;
  subject_ref: string;
  user_email: string | null;
  credit_pack_points: number | null;
  amount_cents: number;
  status: BillingOrder["status"];
  payment_method: string;
  payment_ref: string | null;
  note: string | null;
  paid_at: Date | null;
  refunded_points: number;
  refunded_amount_cents: number;
  cancelled_at: Date | null;
  failed_at: Date | null;
  last_refund_at: Date | null;
  last_reversed_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

function toIso(value: Date | string | null) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapOrder(row: OrderRow): BillingOrder {
  return {
    id: row.id,
    orderNo: row.order_no,
    userId: row.user_id,
    userEmail: row.user_email,
    points: row.credit_pack_points,
    amountCents: Number(row.amount_cents),
    status: row.status,
    paymentMethod: row.payment_method,
    paymentRef: row.payment_ref,
    note: row.note,
    paidAt: toIso(row.paid_at),
    refundedPoints: Number(row.refunded_points ?? 0),
    refundedAmountCents: Number(row.refunded_amount_cents ?? 0),
    cancelledAt: toIso(row.cancelled_at),
    failedAt: toIso(row.failed_at),
    lastRefundAt: toIso(row.last_refund_at),
    lastReversedAt: toIso(row.last_reversed_at),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

function subjectRef(userId: string) {
  return createHash("sha256").update(userId).digest("hex");
}

const orderSelect = `
  SELECT o.id, o.order_no, o.user_id, u.email AS user_email,
         o.credit_pack_points, o.amount_cents, o.status, o.payment_method,
         o.payment_ref, o.note, o.paid_at, o.refunded_points,
         o.refunded_amount_cents, o.cancelled_at, o.failed_at,
         o.last_refund_at, o.last_reversed_at, o.created_at, o.updated_at
  FROM billing_orders o
  LEFT JOIN users u ON u.id = o.user_id
`;

export async function getBillingOrder(orderId: string) {
  const result = await query<OrderRow>(
    `${orderSelect} WHERE o.id = $1 LIMIT 1`,
    [orderId],
  );
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

export async function listBillingOrders(limit = 50) {
  const result = await query<OrderRow>(
    `${orderSelect}
     ORDER BY o.created_at DESC
     LIMIT $1`,
    [Math.min(100, Math.max(1, limit))],
  );
  return result.rows.map(mapOrder);
}

export async function createManualOrder({
  userId,
  points,
  amountCents,
  note,
  actorId,
  actorRole,
}: {
  userId: string;
  points: number;
  amountCents: number;
  note?: string | null;
  actorId: string;
  actorRole: string;
}) {
  if (!Number.isInteger(points) || points < 1 || points > 100000) {
    throw new ApiError("INVALID_REQUEST", "点数包点数需为 1 到 100000 的整数。", 400);
  }
  if (!Number.isInteger(amountCents) || amountCents < 0 || amountCents > 100000000) {
    throw new ApiError("INVALID_REQUEST", "订单金额（分）无效。", 400);
  }
  const orderId = randomUUID();
  const orderNo = `ORD-${Date.now()}-${randomBytes(3).toString("hex").toUpperCase()}`;
  await withTransaction(async (client) => {
    const user = await client.query<{ id: string }>(
      "SELECT id FROM users WHERE id = $1",
      [userId],
    );
    if (!user.rows[0]) throw new ApiError("USER_NOT_FOUND", "用户不存在。", 404);
    await client.query(
      `INSERT INTO billing_orders (
         id, order_no, user_id, subject_ref, order_type, credit_pack_points,
         amount_cents, status, payment_method, note, created_by
       )
       VALUES ($1, $2, $3, $4, 'credit_pack', $5, $6, 'pending_payment',
               'manual', $7, $8)`,
      [
        orderId,
        orderNo,
        userId,
        subjectRef(userId),
        points,
        amountCents,
        note?.trim().slice(0, 500) || null,
        actorId,
      ],
    );
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES ($1, $2, $3, 'order.create', 'billing_order', $4, $5::jsonb)`,
      [
        actorId,
        subjectRef(actorId),
        actorRole,
        orderId,
        JSON.stringify({ userId, points, amountCents }),
      ],
    );
  });
  await recordProductEvent("order_created", {
    userId,
    properties: { points, amountCents },
  });
  return getBillingOrder(orderId);
}

export async function confirmManualOrder({
  orderId,
  paymentRef,
  note,
  actorId,
  actorRole,
}: {
  orderId: string;
  paymentRef?: string | null;
  note?: string | null;
  actorId: string;
  actorRole: string;
}) {
  await withTransaction(async (client) => {
    const found = await client.query<OrderRow>(
      `SELECT *
       FROM billing_orders
       WHERE id = $1
       FOR UPDATE`,
      [orderId],
    );
    const order = found.rows[0];
    if (!order) throw new ApiError("ORDER_NOT_FOUND", "订单不存在。", 404);
    if (order.status !== "pending_payment") {
      throw new ApiError("ORDER_INVALID_STATE", "只有待确认订单可以确认到账。", 409);
    }
    if (!order.user_id || !order.credit_pack_points || order.credit_pack_points <= 0) {
      throw new ApiError("ORDER_INVALID_STATE", "订单缺少有效用户或点数，无法入账。", 409);
    }
    const updated = await client.query<{ id: string }>(
      `UPDATE billing_orders
       SET status = 'paid', payment_ref = $1, paid_by = $2, paid_at = now(),
           note = COALESCE($3, note), updated_at = now()
       WHERE id = $4
       RETURNING id`,
      [
        paymentRef?.trim().slice(0, 200) || null,
        actorId,
        note?.trim().slice(0, 500) || null,
        orderId,
      ],
    );
    if (!updated.rows[0]) throw new ApiError("ORDER_NOT_FOUND", "订单不存在。", 404);
    const lotId = randomUUID();
    const lotKey = `paid_pack:${orderId}`;
    await client.query(
      `INSERT INTO ai_credit_lots (
         id, user_id, subject_ref, source_type, source_ref, idempotency_key,
         points_total, points_remaining, status, note, created_by
       )
       VALUES ($1, $2, $3, 'paid_pack', $4, $5, $6, $6, 'active', $7, $8)`,
      [
        lotId,
        order.user_id,
        order.subject_ref,
        orderId,
        lotKey,
        order.credit_pack_points,
        `人工确认到账 ${order.order_no}`,
        actorId,
      ],
    );
    await client.query(
      `INSERT INTO ai_credit_transactions (
         user_id, subject_ref, lot_id, type, points_delta, idempotency_key,
         actor_type, actor_id, note
       )
       VALUES ($1, $2, $3, 'grant', $4, $5, 'admin', $6, $7)`,
      [
        order.user_id,
        order.subject_ref,
        lotId,
        order.credit_pack_points,
        `order_grant:${orderId}`,
        actorId,
        `人工到账 ${order.order_no}`,
      ],
    );
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES ($1, $2, $3, 'order.confirm', 'billing_order', $4, $5::jsonb)`,
      [
        actorId,
        subjectRef(actorId),
        actorRole,
        orderId,
        JSON.stringify({ points: order.credit_pack_points, amountCents: order.amount_cents }),
      ],
    );
  });
  const paidOrder = await getBillingOrder(orderId);
  if (paidOrder) {
    await recordProductEvent("order_paid", {
      userId: paidOrder.userId,
      properties: {
        points: paidOrder.points ?? 0,
        amountCents: paidOrder.amountCents,
      },
    });
  }
  return paidOrder;
}

export async function cancelManualOrder({
  orderId,
  reason,
  actorId,
  actorRole,
}: {
  orderId: string;
  reason: string;
  actorId: string;
  actorRole: string;
}) {
  if (reason.trim().length < 2) {
    throw new ApiError("INVALID_REQUEST", "请填写取消原因，至少 2 个字符。", 400);
  }
  await withTransaction(async (client) => {
    const found = await client.query<OrderRow>(
      "SELECT * FROM billing_orders WHERE id = $1 FOR UPDATE",
      [orderId],
    );
    const order = found.rows[0];
    if (!order) throw new ApiError("ORDER_NOT_FOUND", "订单不存在。", 404);
    if (order.status !== "pending_payment") {
      throw new ApiError("ORDER_INVALID_STATE", "只有待确认订单可以取消。", 409);
    }
    await client.query(
      `UPDATE billing_orders
       SET status = 'cancelled', cancelled_at = now(),
           note = COALESCE($1, note), updated_at = now()
       WHERE id = $2`,
      [reason.trim().slice(0, 500), orderId],
    );
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES ($1, $2, $3, 'order.cancel', 'billing_order', $4, $5::jsonb)`,
      [
        actorId,
        subjectRef(actorId),
        actorRole,
        orderId,
        JSON.stringify({ reason: reason.trim().slice(0, 200) }),
      ],
    );
  });
  return getBillingOrder(orderId);
}

export async function failManualOrder({
  orderId,
  reason,
  actorId,
  actorRole,
}: {
  orderId: string;
  reason: string;
  actorId: string;
  actorRole: string;
}) {
  if (reason.trim().length < 2) {
    throw new ApiError("INVALID_REQUEST", "请填写异常原因，至少 2 个字符。", 400);
  }
  await withTransaction(async (client) => {
    const found = await client.query<OrderRow>(
      "SELECT * FROM billing_orders WHERE id = $1 FOR UPDATE",
      [orderId],
    );
    const order = found.rows[0];
    if (!order) throw new ApiError("ORDER_NOT_FOUND", "订单不存在。", 404);
    if (order.status !== "pending_payment") {
      throw new ApiError(
        "ORDER_INVALID_STATE",
        "只有待确认订单可以标记为支付失败。",
        409,
      );
    }
    await client.query(
      `UPDATE billing_orders
       SET status = 'failed', failed_at = now(),
           note = COALESCE($1, note), updated_at = now()
       WHERE id = $2`,
      [reason.trim().slice(0, 500), orderId],
    );
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES ($1, $2, $3, 'order.fail', 'billing_order', $4, $5::jsonb)`,
      [
        actorId,
        subjectRef(actorId),
        actorRole,
        orderId,
        JSON.stringify({ reason: reason.trim().slice(0, 200) }),
      ],
    );
  });
  return getBillingOrder(orderId);
}

export async function refundManualOrder({
  orderId,
  reason,
  actorId,
  actorRole,
  points,
  amountCents,
  idempotencyKey,
  mode = "refund",
}: {
  orderId: string;
  reason: string;
  actorId: string;
  actorRole: string;
  points?: number | null;
  amountCents?: number | null;
  idempotencyKey?: string | null;
  mode?: "refund" | "reversal";
}) {
  if (reason.trim().length < 2) {
    throw new ApiError("INVALID_REQUEST", "请填写退款原因，至少 2 个字符。", 400);
  }
  const requestKey =
    idempotencyKey?.trim().slice(0, 120) || randomUUID();
  const ledgerKey = `order_refund:${orderId}:${requestKey}`;
  await withTransaction(async (client) => {
    const found = await client.query<OrderRow>(
      "SELECT * FROM billing_orders WHERE id = $1 FOR UPDATE",
      [orderId],
    );
    const order = found.rows[0];
    if (!order) throw new ApiError("ORDER_NOT_FOUND", "订单不存在。", 404);
    if (order.status !== "paid" && order.status !== "partially_refunded") {
      throw new ApiError(
        "ORDER_INVALID_STATE",
        "只有已确认到账或部分退款订单可以退款/冲正。",
        409,
      );
    }
    const existingRefund = await client.query(
      "SELECT id FROM billing_order_refunds WHERE idempotency_key = $1",
      [ledgerKey],
    );
    if (existingRefund.rows[0]) return;
    const totalPoints = Number(order.credit_pack_points ?? 0);
    if (!Number.isInteger(totalPoints) || totalPoints <= 0) {
      throw new ApiError("ORDER_INVALID_STATE", "订单点数无效。", 409);
    }
    const alreadyRefundedPoints = Number(order.refunded_points ?? 0);
    const alreadyRefundedAmount = Number(order.refunded_amount_cents ?? 0);
    const remainingPoints = totalPoints - alreadyRefundedPoints;
    const remainingAmount = Number(order.amount_cents) - alreadyRefundedAmount;
    if (remainingPoints <= 0 || remainingAmount < 0) {
      throw new ApiError("ORDER_INVALID_STATE", "该订单没有可退款余额。", 409);
    }

    let refundPoints: number;
    let refundAmount: number;
    if (mode === "reversal" || (points == null && amountCents == null)) {
      refundPoints = remainingPoints;
      refundAmount = remainingAmount;
    } else {
      if (
        typeof points !== "number" ||
        !Number.isInteger(points) ||
        typeof amountCents !== "number" ||
        !Number.isInteger(amountCents)
      ) {
        throw new ApiError(
          "INVALID_REQUEST",
          "部分退款需要同时提供整数点数和整数金额（分）。",
          400,
        );
      }
      refundPoints = points;
      refundAmount = amountCents;
    }
    if (
      refundPoints <= 0 ||
      refundPoints > remainingPoints ||
      refundAmount < 0 ||
      refundAmount > remainingAmount
    ) {
      throw new ApiError(
        "ORDER_REFUND_AMOUNT_INVALID",
        "退款点数或金额超过订单可退款余额。",
        400,
      );
    }
    const nextRemainingPoints = remainingPoints - refundPoints;
    const nextRemainingAmount = remainingAmount - refundAmount;
    if ((nextRemainingPoints === 0) !== (nextRemainingAmount === 0)) {
      throw new ApiError(
        "ORDER_REFUND_MISMATCH",
        "部分退款的点数与金额必须同时退完或同时保留余额。",
        400,
      );
    }

    const lot = await client.query<{
      id: string;
      points_remaining: number;
      points_total: number;
    }>(
      `SELECT id, points_remaining, points_total
       FROM ai_credit_lots
       WHERE source_type = 'paid_pack' AND source_ref = $1
       FOR UPDATE`,
      [orderId],
    );
    const creditLot = lot.rows[0];
    if (!creditLot) {
      throw new ApiError("ORDER_REFUND_FAILED", "未找到对应的点数批次，无法退款。", 409);
    }
    const remainingLotPoints = Number(creditLot.points_remaining);
    if (remainingLotPoints < refundPoints) {
      throw new ApiError(
        "ORDER_REFUND_POINTS_USED",
        "订单中申请退款的点数已被使用，不能超过未使用点数。",
        409,
      );
    }
    const nextLotPoints = remainingLotPoints - refundPoints;
    await client.query(
      `UPDATE ai_credit_lots
       SET points_remaining = $1,
           status = CASE WHEN $1 = 0 THEN 'reversed' ELSE status END
       WHERE id = $2`,
      [nextLotPoints, creditLot.id],
    );
    await client.query(
      `INSERT INTO ai_credit_transactions (
         user_id, subject_ref, lot_id, type, points_delta, idempotency_key,
         actor_type, actor_id, note
       )
       VALUES ($1, $2, $3, 'refund', $4, $5, 'admin', $6, $7)`,
      [
        order.user_id,
        order.subject_ref,
        creditLot.id,
        -refundPoints,
        ledgerKey,
        actorId,
        reason.trim().slice(0, 500),
      ],
    );
    await client.query(
      `INSERT INTO billing_order_refunds (
         order_id, user_id, subject_ref, kind, points, amount_cents,
         reason, idempotency_key, actor_id, actor_role
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        orderId,
        order.user_id,
        order.subject_ref,
        mode,
        refundPoints,
        refundAmount,
        reason.trim().slice(0, 500),
        ledgerKey,
        actorId,
        actorRole,
      ],
    );
    const finalStatus =
      nextRemainingPoints === 0 ? "refunded" : "partially_refunded";
    await client.query(
      `UPDATE billing_orders
       SET status = $1,
           refunded_points = refunded_points + $2,
           refunded_amount_cents = refunded_amount_cents + $3,
           last_refund_at = CASE WHEN $4 = 'refund' THEN now() ELSE last_refund_at END,
           last_reversed_at = CASE WHEN $4 = 'reversal' THEN now() ELSE last_reversed_at END,
           note = COALESCE($5, note),
           updated_at = now()
       WHERE id = $6`,
      [
        finalStatus,
        refundPoints,
        refundAmount,
        mode,
        reason.trim().slice(0, 500),
        orderId,
      ],
    );
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES ($1, $2, $3, $4, 'billing_order', $5, $6::jsonb)`,
      [
        actorId,
        subjectRef(actorId),
        actorRole,
        mode === "reversal" ? "order.reversal" : "order.refund",
        orderId,
        JSON.stringify({
          kind: mode,
          points: refundPoints,
          amountCents: refundAmount,
          refundedPoints: alreadyRefundedPoints + refundPoints,
          refundedAmountCents: alreadyRefundedAmount + refundAmount,
          reason: reason.trim().slice(0, 200),
        }),
      ],
    );
  });
  const refundedOrder = await getBillingOrder(orderId);
  if (refundedOrder) {
    await recordProductEvent("order_refunded", {
      userId: refundedOrder.userId,
      properties: {
        kind: mode,
        refundedPoints: refundedOrder.refundedPoints,
        status: refundedOrder.status,
      },
    });
  }
  return refundedOrder;
}
