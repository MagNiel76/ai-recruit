if (typeof window !== "undefined") {
  throw new Error(
    "请求安全模块不能在浏览器中运行，请只在服务端代码中引用。",
  );
}

import { query } from "./db";
import { ApiError } from "./http";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * PostgreSQL 共享存储固定窗口限流。
 *
 * 每次请求都通过唯一键 (bucket_key, window_start) 原子自增，因此多个
 * Next.js 实例共享同一窗口计数，不会因实例扩容而绕过限流。安全相关接口
 * 在共享限流存储不可用时采取 fail-closed，而不是回退到无限流。
 */
export async function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  message = "请求过于频繁，请稍后再试。",
) {
  const now = Date.now();
  const safeWindowMs = Math.max(1000, Math.trunc(windowMs));
  const windowStartMs = Math.floor(now / safeWindowMs) * safeWindowMs;
  const windowStart = new Date(windowStartMs);
  const resetAt = new Date(windowStartMs + safeWindowMs);
  try {
    const result = await query<{
      hits: number;
      expires_at: Date;
    }>(
      `INSERT INTO rate_limit_buckets (bucket_key, window_start, hits, expires_at)
       VALUES ($1, $2, 1, $3)
       ON CONFLICT (bucket_key, window_start)
       DO UPDATE SET hits = rate_limit_buckets.hits + 1
       RETURNING hits, expires_at`,
      [key.slice(0, 500), windowStart, resetAt],
    );
    const row = result.rows[0];
    const hits = Number(row?.hits ?? 0);
    if (hits > limit) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((new Date(row?.expires_at ?? resetAt).getTime() - now) / 1000),
      );
      throw new ApiError(
        "RATE_LIMITED",
        `${message}请 ${retryAfterSeconds} 秒后再试。`,
        429,
        { "Retry-After": String(retryAfterSeconds) },
      );
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "RATE_LIMIT_UNAVAILABLE",
      "安全校验服务暂时不可用，请稍后重试。",
      503,
    );
  }
}

/**
 * 是否信任反向代理写入的转发头。
 * 默认：开发环境 true（便于本地/测试区分客户端），生产环境 false。
 * 生产部署必须由可信反向代理覆盖这些头后再显式设置 TRUST_PROXY_HEADERS=true。
 */
export function isTrustedProxyHeaders() {
  const raw = process.env.TRUST_PROXY_HEADERS?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function getClientAddress(request: Request) {
  if (!isTrustedProxyHeaders()) return "direct";
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const address = forwarded || realIp || "direct";
  return address.slice(0, 80).toLowerCase();
}

function normalizeOrigin(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
}

function getAllowedOrigins(request: Request) {
  const origins = new Set<string>();
  const requestUrl = new URL(request.url);
  const configuredOrigin = normalizeOrigin(process.env.APP_ORIGIN ?? null);
  // 生产环境必须显式配置 APP_ORIGIN；未配置时 fail-closed，避免 Host/代理头伪造。
  if (configuredOrigin) {
    origins.add(configuredOrigin);
    return origins;
  }
  if (process.env.NODE_ENV === "production") {
    return origins;
  }

  origins.add(requestUrl.origin.toLowerCase());
  if (!isTrustedProxyHeaders()) return origins;

  const host = request.headers.get("host")?.split(",")[0]?.trim();
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const protocols = new Set(
    [requestUrl.protocol.replace(":", ""), forwardedProto].filter(
      (item): item is string => item === "http" || item === "https",
    ),
  );
  for (const sourceHost of [host, forwardedHost]) {
    if (!sourceHost) continue;
    for (const protocol of protocols) {
      const normalized = normalizeOrigin(`${protocol}://${sourceHost}`);
      if (normalized) origins.add(normalized);
    }
  }

  return origins;
}

/**
 * 对会改变状态的请求执行同源校验，防御跨站请求伪造（CSRF）。
 * 浏览器请求必须提供同源 Origin，或提供同源 Sec-Fetch-Site/Referer；
 * 非浏览器客户端调用写接口时必须显式发送 Origin。
 */
export function assertSameOrigin(request: Request) {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return;
  const allowedOrigins = getAllowedOrigins(request);
  const origin = normalizeOrigin(request.headers.get("origin"));
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  const refererHeader = request.headers.get("referer");
  const refererOrigin = refererHeader
    ? normalizeOrigin(refererHeader)
    : null;

  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new ApiError(
      "CROSS_SITE_REQUEST",
      "跨站请求已被拒绝，请从当前站点页面重新操作。",
      403,
    );
  }

  if (origin) {
    if (!allowedOrigins.has(origin)) {
      throw new ApiError(
        "CROSS_SITE_REQUEST",
        "请求来源校验失败，请从当前站点页面重新操作。",
        403,
      );
    }
    return;
  }

  if (refererHeader) {
    if (!refererOrigin || !allowedOrigins.has(refererOrigin)) {
      throw new ApiError(
        "CROSS_SITE_REQUEST",
        "请求来源校验失败，请从当前站点页面重新操作。",
        403,
      );
    }
    return;
  }

  if (fetchSite === "same-origin" || fetchSite === "none") return;

  throw new ApiError(
    "ORIGIN_REQUIRED",
    "无法验证请求来源，请从页面重新操作。",
    403,
  );
}
