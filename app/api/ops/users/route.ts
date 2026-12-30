import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/server/admin";
import { handleApiError } from "@/lib/server/http";
import { listOpsUsers } from "@/lib/server/ops-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminUser();
    const q = new URL(request.url).searchParams.get("q") ?? "";
    const users = await listOpsUsers(q);
    return NextResponse.json(
      { ok: true, data: users },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Ops users error",
      fallbackMessage: "用户列表加载失败，请稍后重试。",
    });
  }
}
