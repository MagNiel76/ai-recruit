import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/server/auth";
import { grantCurrentConsents } from "@/lib/server/consent";
import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    await enforceRateLimit(
      `auth:consent:${user.id}`,
      10,
      60 * 60_000,
      "授权操作过于频繁，",
    );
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
    if (
      record.acceptTerms !== true ||
      record.acceptPrivacy !== true ||
      record.acceptAiProcessing !== true
    ) {
      throw new ApiError(
        "CONSENT_REQUIRED",
        "请完整阅读并同意用户协议、隐私政策和 AI 数据处理授权。",
        400,
      );
    }
    await grantCurrentConsents(user.id);
    const updated = await getCurrentUser();
    return NextResponse.json(
      { ok: true, user: updated },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Consent accept error",
      fallbackMessage: "授权保存失败，请稍后重试。",
    });
  }
}
