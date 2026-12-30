import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { writeAuditLog } from "@/lib/server/audit";
import { ApiError, handleApiError } from "@/lib/server/http";
import { createBetaInviteBatch } from "@/lib/server/invites";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, membership } = await requireAdminUser(["owner", "admin"], {
      requireMfa: true,
    });
    await enforceRateLimit(
      `ops-invite-batch:${user.id}`,
      10,
      10 * 60_000,
      "批量创建请求过于频繁，",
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
    const emails = Array.isArray(record.emails)
      ? record.emails.filter(
          (item): item is string => typeof item === "string",
        )
      : undefined;
    const count =
      typeof record.count === "number" ? record.count : undefined;
    const expiresInDays =
      typeof record.expiresInDays === "number"
        ? record.expiresInDays
        : undefined;
    const created = await createBetaInviteBatch({
      emails,
      count,
      expiresInDays,
      note: typeof record.note === "string" ? record.note : null,
      createdBy: user.id,
    });
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: membership.role,
      action: "invite.batch_create",
      targetType: "beta_invite",
      metadata: {
        count: created.length,
        emailBound: Boolean(emails?.length),
      },
    });
    return NextResponse.json(
      { ok: true, data: { invites: created } },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops invite batch error",
      fallbackMessage: "批量创建邀请码失败，请稍后重试。",
    });
  }
}
