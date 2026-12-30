import { NextResponse, type NextRequest } from "next/server";

import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  destroySession,
} from "@/lib/server/auth";
import { handleApiError } from "@/lib/server/http";
import { assertSameOrigin } from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Auth logout origin check error",
      fallbackMessage: "退出登录失败，请刷新页面后重试。",
    });
  }
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    try {
      await destroySession(token);
    } catch (error) {
      console.error(
        "Auth logout error:",
        error instanceof Error ? error.name : "unknown error",
      );
    }
  }

  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: 0,
  });
  return response;
}
