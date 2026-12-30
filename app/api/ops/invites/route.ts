import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { writeAuditLog } from "@/lib/server/audit";
import { ApiError, handleApiError } from "@/lib/server/http";
import {
  createBetaInvite,
  listBetaInvites,
  revokeBetaInvite,
} from "@/lib/server/invites";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";
import { isValidUuid } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdminUser();
    return NextResponse.json(
      { ok: true, data: await listBetaInvites() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops invites list error",
      fallbackMessage: "邀请码列表加载失败，请稍后重试。",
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
      `ops-invite:${user.id}`,
      40,
      10 * 60_000,
      "操作过于频繁，",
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
    const created = await createBetaInvite({
      email: typeof record.email === "string" ? record.email : null,
      expiresInDays:
        typeof record.expiresInDays === "number" ? record.expiresInDays : 14,
      note: typeof record.note === "string" ? record.note : null,
      createdBy: user.id,
    });
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: membership.role,
      action: "beta_invite.create",
      targetType: "beta_invite",
      targetId: created.id,
      metadata: {
        emailRestricted: Boolean(created.email),
        expiresAt: created.expiresAt,
      },
    });
    return NextResponse.json(
      { ok: true, data: created },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops invite create error",
      fallbackMessage: "邀请码创建失败，请稍后重试。",
    });
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, membership } = await requireAdminUser(["owner", "admin"], {
      requireMfa: true,
    });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    const record =
      typeof body === "object" && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const id = typeof record.id === "string" ? record.id : "";
    if (
      !isValidUuid(id) ||
      record.action !== "revoke"
    ) {
      throw new ApiError("INVALID_REQUEST", "邀请码操作无效。", 400);
    }
    await revokeBetaInvite(id);
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: membership.role,
      action: "beta_invite.revoke",
      targetType: "beta_invite",
      targetId: id,
      metadata: {},
    });
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops invite revoke error",
      fallbackMessage: "邀请码撤销失败，请稍后重试。",
    });
  }
}
