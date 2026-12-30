import { NextResponse } from "next/server";

import { getAiUsageSummary } from "@/lib/server/ai-usage-data";
import { handleApiError, requireApiUser } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireApiUser();
    const daysParam = new URL(request.url).searchParams.get("days");
    const days = daysParam ? Number(daysParam) : 30;
    const data = await getAiUsageSummary(user.id, days);
    return NextResponse.json(
      { ok: true, data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "AI usage summary error",
      fallbackMessage: "AI 用量统计加载失败，请稍后重试。",
    });
  }
}
