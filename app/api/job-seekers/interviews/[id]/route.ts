import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import {
  abandonInterviewSession,
  deleteInterviewSession,
  getInterviewSession,
} from "@/lib/server/interview-data";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireApiUser("seeker");
    const { id } = await context.params;
    const session = await getInterviewSession(user.id, id);
    if (!session) {
      throw new ApiError(
        "INTERVIEW_NOT_FOUND",
        "模拟面试不存在或当前账号无权访问。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true, data: session },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Interview session detail error",
      fallbackMessage: "模拟面试详情加载失败，请稍后重试。",
    });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("seeker");
    await enforceRateLimit(
      `mutation:${user.id}`,
      60,
      60_000,
      "操作过于频繁，",
    );
    const { id } = await context.params;
    const deleted = await deleteInterviewSession(user.id, id);
    if (!deleted) {
      throw new ApiError(
        "INTERVIEW_NOT_FOUND",
        "模拟面试不存在或当前账号无权删除。",
        404,
      );
    }
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Interview session delete error",
      fallbackMessage: "模拟面试记录删除失败，请稍后重试。",
    });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser("seeker");
    await enforceRateLimit(
      `mutation:${user.id}`,
      60,
      60_000,
      "操作过于频繁，",
    );
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "请求内容无法读取。", 400);
    }
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      (body as Record<string, unknown>).action !== "abandon"
    ) {
      throw new ApiError("INVALID_REQUEST", "面试操作无效。", 400);
    }
    const { id } = await context.params;
    const abandoned = await abandonInterviewSession(user.id, id);
    if (!abandoned) {
      throw new ApiError(
        "INTERVIEW_NOT_ACTIVE",
        "模拟面试不存在、无权访问，或已经结束。",
        409,
      );
    }
    const session = await getInterviewSession(user.id, id);
    return NextResponse.json(
      { ok: true, data: session },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Interview session abandon error",
      fallbackMessage: "结束模拟面试失败，请稍后重试。",
    });
  }
}
