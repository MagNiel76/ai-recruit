import { NextResponse } from "next/server";

import { requireApiUser } from "@/lib/server/http";
import { handleApiError } from "@/lib/server/http";
import { getRecruiterCandidates } from "@/lib/server/recruiter-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiUser("recruiter");
    const candidates = await getRecruiterCandidates(user.id);
    return NextResponse.json(
      { ok: true, data: candidates },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter candidates list error",
      fallbackMessage: "候选人列表加载失败，请稍后重试。",
    });
  }
}
