import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { writeAuditLog } from "@/lib/server/audit";
import { query } from "@/lib/server/db";
import { ApiError, handleApiError } from "@/lib/server/http";
import { assertSameOrigin } from "@/lib/server/request-security";
import { isValidUuid } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = new Set(["new", "triaged", "planned", "resolved", "closed"]);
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
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new ApiError("INVALID_REQUEST", "请求格式不正确。", 400);
    }
    const record = body as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    if (!isValidUuid(id)) {
      throw new ApiError("INVALID_REQUEST", "反馈编号无效。", 400);
    }
    const status = typeof record.status === "string" ? record.status : "";
    if (!STATUSES.has(status)) {
      throw new ApiError("INVALID_REQUEST", "反馈状态无效。", 400);
    }
    const adminNote =
      typeof record.adminNote === "string"
        ? record.adminNote.trim().slice(0, 1000)
        : null;
    const updated = await query<{ id: string }>(
      `UPDATE feedback_submissions
       SET status = $1, admin_note = $2, updated_at = now()
       WHERE id = $3
       RETURNING id`,
      [status, adminNote, id],
    );
    if (!updated.rows[0]) {
      throw new ApiError("NOT_FOUND", "反馈不存在。", 404);
    }
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: membership.role,
      action: "feedback.update",
      targetType: "feedback",
      targetId: id,
      metadata: { status },
    });
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops feedback update error",
      fallbackMessage: "反馈更新失败，请稍后重试。",
    });
  }
}
