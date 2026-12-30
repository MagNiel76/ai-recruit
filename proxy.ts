import { NextResponse, type NextRequest } from "next/server";

import { logStructured } from "@/lib/server/log";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH"]);
const JSON_LIMIT_BYTES = 512 * 1024;
const UPLOAD_LIMIT_BYTES = 11 * 1024 * 1024;
const UPLOAD_PATHS = new Set([
  "/api/job-seekers/resumes",
  "/api/recruiters/resumes/import",
  "/api/recruiters/resume-parser",
]);

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json(
    { ok: false, error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function nextWithRequestId(request: NextRequest, requestId: string) {
  const headers = new Headers(request.headers);
  headers.set("x-request-id", requestId);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-request-id", requestId);
  return response;
}

function isDesktopAuthorized(request: NextRequest) {
  if (process.env.DESKTOP_MODE !== "true") return true;
  const expected = process.env.DESKTOP_ACCESS_TOKEN?.trim();
  const received = request.headers.get("x-ai-recruit-desktop-token")?.trim();
  return Boolean(expected && received && expected === received);
}

export function proxy(request: NextRequest) {
  if (!isDesktopAuthorized(request)) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "DESKTOP_UNAUTHORIZED",
          message: "仅允许 AI Recruit 桌面应用访问本地服务。",
        },
      },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const incomingId = request.headers.get("x-request-id")?.trim() ?? "";
  const requestId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      incomingId,
    )
      ? incomingId
      : crypto.randomUUID();
  logStructured("info", "api_request", {
    requestId,
    method: request.method,
    path: request.nextUrl.pathname,
  });
  if (!WRITE_METHODS.has(request.method.toUpperCase())) {
    return nextWithRequestId(request, requestId);
  }
  const path = request.nextUrl.pathname;
  const limit = UPLOAD_PATHS.has(path) ? UPLOAD_LIMIT_BYTES : JSON_LIMIT_BYTES;
  const rawLength = request.headers.get("content-length");
  if (!rawLength) {
    // 没有 Content-Length 的流式请求仍受 Next 的 proxyClientMaxBodySize
    // 缓冲上限保护；标准浏览器/Node 客户端会发送长度。
    return nextWithRequestId(request, requestId);
  }
  const length = Number(rawLength);
  if (!Number.isFinite(length) || length < 0) {
    return errorResponse("INVALID_REQUEST", "请求长度无效。", 400);
  }
  if (length > limit) {
    return errorResponse(
      "PAYLOAD_TOO_LARGE",
      UPLOAD_PATHS.has(path)
        ? "上传内容超过 10 MB 的文件大小限制。"
        : "请求内容超过大小限制，请精简后重试。",
      413,
    );
  }
  return nextWithRequestId(request, requestId);
}

export const config = {
  // 桌面模式需要对页面与 API 都校验本地访问 token；网页版在该校验关闭时
  // 继续按原 API 安全逻辑处理，仅额外透传 request-id。
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml).*)"],
};
