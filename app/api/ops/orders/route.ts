import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { ApiError, handleApiError } from "@/lib/server/http";
import {
  cancelManualOrder,
  confirmManualOrder,
  createManualOrder,
  failManualOrder,
  listBillingOrders,
  refundManualOrder,
} from "@/lib/server/orders";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { isValidUuid } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function readRecord(body: unknown) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "请求格式不正确。", 400);
  }
  return body as Record<string, unknown>;
}

export async function GET() {
  try {
    await requireAdminUser();
    return NextResponse.json(
      { ok: true, data: await listBillingOrders() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops orders list error",
      fallbackMessage: "订单列表加载失败，请稍后重试。",
    });
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, membership } = await requireAdminUser(["owner", "admin"], {
      requireMfa: true,
    });
    await enforceRateLimit(`ops-order:${user.id}`, 40, 10 * 60_000, "操作过于频繁，");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    const record = readRecord(body);
    const userId = typeof record.userId === "string" ? record.userId : "";
    if (!isValidUuid(userId)) {
      throw new ApiError("INVALID_REQUEST", "用户编号无效。", 400);
    }
    const order = await createManualOrder({
      userId,
      points: typeof record.points === "number" ? record.points : NaN,
      amountCents:
        typeof record.amountCents === "number" ? record.amountCents : NaN,
      note: typeof record.note === "string" ? record.note : null,
      actorId: user.id,
      actorRole: membership.role,
    });
    return NextResponse.json(
      { ok: true, data: order },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops order create error",
      fallbackMessage: "订单创建失败，请稍后重试。",
    });
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, membership } = await requireAdminUser(["owner", "admin"], {
      requireMfa: true,
    });
    await enforceRateLimit(`ops-order:${user.id}`, 60, 10 * 60_000, "操作过于频繁，");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    const record = readRecord(body);
    const orderId = typeof record.id === "string" ? record.id : "";
    if (!isValidUuid(orderId)) {
      throw new ApiError("INVALID_REQUEST", "订单编号无效。", 400);
    }
    let order;
    if (record.action === "confirm") {
      order = await confirmManualOrder({
        orderId,
        paymentRef: typeof record.paymentRef === "string" ? record.paymentRef : null,
        note: typeof record.note === "string" ? record.note : null,
        actorId: user.id,
        actorRole: membership.role,
      });
    } else if (record.action === "refund") {
      order = await refundManualOrder({
        orderId,
        reason: typeof record.reason === "string" ? record.reason : "",
        points: typeof record.points === "number" ? record.points : null,
        amountCents:
          typeof record.amountCents === "number" ? record.amountCents : null,
        idempotencyKey:
          typeof record.idempotencyKey === "string"
            ? record.idempotencyKey
            : null,
        actorId: user.id,
        actorRole: membership.role,
      });
    } else if (record.action === "reverse") {
      order = await refundManualOrder({
        orderId,
        reason: typeof record.reason === "string" ? record.reason : "",
        idempotencyKey:
          typeof record.idempotencyKey === "string"
            ? record.idempotencyKey
            : null,
        mode: "reversal",
        actorId: user.id,
        actorRole: membership.role,
      });
    } else if (record.action === "cancel") {
      order = await cancelManualOrder({
        orderId,
        reason: typeof record.reason === "string" ? record.reason : "",
        actorId: user.id,
        actorRole: membership.role,
      });
    } else if (record.action === "fail") {
      order = await failManualOrder({
        orderId,
        reason: typeof record.reason === "string" ? record.reason : "",
        actorId: user.id,
        actorRole: membership.role,
      });
    } else {
      throw new ApiError("INVALID_REQUEST", "订单操作无效。", 400);
    }
    return NextResponse.json(
      { ok: true, data: order },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops order update error",
      fallbackMessage: "订单操作失败，请稍后重试。",
    });
  }
}
