import { NextResponse } from "next/server";

import { writeAuditLog } from "@/lib/server/audit";
import { exportUserData } from "@/lib/server/data-export";
import { handleApiError, requireApiUser } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiUser();
    await enforceRateLimit(
      `account-export:${user.id}`,
      5,
      60 * 60_000,
      "数据导出请求过于频繁，",
    );
    const data = await exportUserData(user.id, user.role);
    await writeAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: "account.export",
      targetType: "user",
      targetId: user.id,
      metadata: { schemaVersion: data.schemaVersion },
    });
    const safeName = user.email.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
    return NextResponse.json(
      { ok: true, data },
      {
        headers: {
          "Cache-Control": "no-store",
          "Content-Disposition": `attachment; filename="ai-recruit-export-${safeName}.json"`,
        },
      },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Account export error",
      fallbackMessage: "数据导出失败，请稍后重试。",
      fallbackCode: "EXPORT_FAILED",
    });
  }
}
