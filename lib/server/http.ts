if (typeof window !== "undefined") {
  throw new Error(
    "HTTP 服务端工具不能在浏览器中运行。",
  );
}

import { NextResponse } from "next/server";
import { headers } from "next/headers";

import type { AuthUser, UserRole } from "@/lib/auth/types";
import { AuthServiceError, getCurrentUser } from "./auth";
import { DatabaseNotConfiguredError } from "./db";
import { logStructured } from "./log";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers?: Record<string, string>;

  constructor(
    code: string,
    message: string,
    status: number,
    headers?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.headers = headers;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export async function requireApiUser(role?: UserRole): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new ApiError("UNAUTHENTICATED", "请先登录后再继续操作。", 401);
  }
  if (role && user.role !== role) {
    throw new ApiError("FORBIDDEN", "当前账号无权访问该功能。", 403);
  }
  return user;
}

export function errorResponse(
  code: string,
  message: string,
  status: number,
  headers?: Record<string, string>,
) {
  return NextResponse.json(
    { ok: false, error: { code, message } },
    {
      status,
      headers: { "Cache-Control": "no-store", ...(headers ?? {}) },
    },
  );
}

function isDatabaseUnavailable(error: unknown) {
  if (error instanceof DatabaseNotConfiguredError) return true;
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  return (
    typeof code === "string" &&
    ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "57P01", "57P03", "08000", "08003", "08006", "3D000"].includes(
      code,
    )
  );
}

export async function handleApiError(
  error: unknown,
  options: {
    logLabel: string;
    fallbackCode?: string;
    fallbackMessage?: string;
  },
): Promise<NextResponse> {
  let requestId: string | null = null;
  try {
    requestId = (await headers()).get("x-request-id");
  } catch {
    requestId = null;
  }
  if (error instanceof ApiError) {
    return errorResponse(
      error.code,
      error.message,
      error.status,
      error.headers,
    );
  }
  if (error instanceof AuthServiceError) {
    return errorResponse(error.code, error.message, error.status);
  }
  if (isDatabaseUnavailable(error)) {
    logStructured("error", "api_database_unavailable", {
      label: options.logLabel,
      requestId,
    });
    return errorResponse(
      "DATABASE_UNAVAILABLE",
      "数据库尚未配置或暂时不可用，当前无法保存或读取数据。",
      503,
    );
  }

  logStructured("error", "api_error", {
    label: options.logLabel,
    errorName: error instanceof Error ? error.name : "unknown error",
    requestId,
  });
  return errorResponse(
    options.fallbackCode ?? "INTERNAL_ERROR",
    options.fallbackMessage ?? "服务暂时不可用，请稍后重试。",
    500,
  );
}
