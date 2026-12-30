import { NextResponse } from "next/server";

import { updateUserProfile } from "@/lib/server/auth";
import {
  ApiError,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    await enforceRateLimit(
      `auth:profile:${user.id}`,
      20,
      10 * 60_000,
      "资料修改过于频繁，",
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
    if (typeof record.name !== "string") {
      throw new ApiError("INVALID_REQUEST", "请填写姓名。", 400);
    }

    const updated = await updateUserProfile(user.id, user.role, {
      name: record.name,
      title: typeof record.title === "string" ? record.title : null,
      company: typeof record.company === "string" ? record.company : null,
    });
    return NextResponse.json(
      { ok: true, user: updated },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Auth profile update error",
      fallbackCode: "AUTH_FAILED",
      fallbackMessage: "个人资料保存失败，请稍后重试。",
    });
  }
}
