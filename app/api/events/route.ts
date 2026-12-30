import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/server/auth";
import {
  isProductEventName,
  recordProductEvent,
} from "@/lib/server/events";
import { ApiError, handleApiError } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
  getClientAddress,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CLIENT_EVENTS = new Set([
  "page_view_home",
  "register_started",
  "plan_viewed",
]);

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(
      `events:ip:${getClientAddress(request)}`,
      120,
      10 * 60_000,
      "事件上报过于频繁，",
    );
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new ApiError("INVALID_REQUEST", "请求格式不正确。", 400);
    }
    const record = body as Record<string, unknown>;
    if (
      !isProductEventName(record.eventName) ||
      !CLIENT_EVENTS.has(record.eventName)
    ) {
      throw new ApiError("INVALID_REQUEST", "事件名称无效。", 400);
    }
    const user = await getCurrentUser().catch(() => null);
    await recordProductEvent(record.eventName, {
      userId: user?.id ?? null,
      role: user?.role ?? null,
      path: typeof record.path === "string" ? record.path : null,
      visitorId:
        typeof record.visitorId === "string" ? record.visitorId : null,
      properties:
        typeof record.properties === "object" && record.properties !== null
          ? (record.properties as Record<string, unknown>)
          : {},
    });
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Product event error",
      fallbackMessage: "事件上报失败。",
      fallbackCode: "EVENT_FAILED",
    });
  }
}
