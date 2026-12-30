import { NextResponse } from "next/server";

import { handleApiError, requireApiUser } from "@/lib/server/http";
import { listRecruiterResumes } from "@/lib/server/recruiter-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiUser("recruiter");
    const resumes = await listRecruiterResumes(user.id);
    return NextResponse.json(
      { ok: true, data: resumes },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter resumes list error",
      fallbackMessage: "简历库加载失败，请稍后重试。",
    });
  }
}
