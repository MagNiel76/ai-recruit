import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import {
  activatePriceVersion,
  createPriceVersion,
  listPriceVersions,
} from "@/lib/server/ai-price-store";
import { writeAuditLog } from "@/lib/server/audit";
import { ApiError, handleApiError } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function readBody(body: unknown) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "请求格式不正确。", 400);
  }
  return body as Record<string, unknown>;
}

export async function GET() {
  try {
    await requireAdminUser();
    return NextResponse.json(
      { ok: true, data: await listPriceVersions() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops pricing list error",
      fallbackMessage: "价格版本加载失败，请稍后重试。",
    });
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, membership } = await requireAdminUser(["owner", "admin"], {
      requireMfa: true,
    });
    await enforceRateLimit(
      `ops-pricing:${user.id}`,
      20,
      10 * 60_000,
      "价格版本操作过于频繁，",
    );
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    const record = readBody(body);
    const version =
      typeof record.version === "string" ? record.version : "";
    await createPriceVersion({
      version,
      modelPrices: record.modelPrices,
      sourceUrl:
        typeof record.sourceUrl === "string" ? record.sourceUrl : null,
      notes: typeof record.notes === "string" ? record.notes : null,
      activate: record.activate === true,
      actorId: user.id,
    });
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: membership.role,
      action: "pricing.version_create",
      targetType: "ai_price_version",
      targetId: version,
      metadata: { activate: record.activate === true },
    });
    return NextResponse.json(
      { ok: true, data: await listPriceVersions() },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops pricing create error",
      fallbackMessage: "价格版本创建失败，请稍后重试。",
    });
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, membership } = await requireAdminUser(["owner", "admin"], {
      requireMfa: true,
    });
    await enforceRateLimit(
      `ops-pricing:${user.id}`,
      20,
      10 * 60_000,
      "价格版本操作过于频繁，",
    );
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    const record = readBody(body);
    const version =
      typeof record.version === "string" ? record.version : "";
    await activatePriceVersion(version);
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: membership.role,
      action: "pricing.version_activate",
      targetType: "ai_price_version",
      targetId: version,
    });
    return NextResponse.json(
      { ok: true, data: await listPriceVersions() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops pricing activate error",
      fallbackMessage: "价格版本启用失败，请稍后重试。",
    });
  }
}
