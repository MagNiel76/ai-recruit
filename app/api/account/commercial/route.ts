import { NextResponse } from "next/server";

import { getCommercialAccount } from "@/lib/server/commercial";
import {
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiUser();
    const data = await getCommercialAccount(user.id, user.role);
    return NextResponse.json(
      { ok: true, data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Commercial account error",
      fallbackMessage: "套餐与额度信息加载失败，请稍后重试。",
    });
  }
}
