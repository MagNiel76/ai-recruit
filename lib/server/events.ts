if (typeof window !== "undefined") {
  throw new Error("产品事件模块不能在浏览器中运行。");
}

import { createHash } from "node:crypto";

import { query } from "./db";
import { logStructured } from "./log";

export const PRODUCT_EVENT_NAMES = [
  "page_view_home",
  "register_started",
  "register_completed",
  "login_completed",
  "resume_uploaded",
  "ai_requested",
  "ai_completed",
  "ai_failed",
  "feedback_submitted",
  "plan_viewed",
  "interview_started",
  "order_created",
  "order_paid",
  "order_refunded",
  "invite_created",
  "limit_reached",
  "admin_action",
] as const;

export type ProductEventName = (typeof PRODUCT_EVENT_NAMES)[number];

function sanitizeProperties(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [key, raw] of Object.entries(value)) {
    if (count >= 20) break;
    if (!/^[a-zA-Z0-9_.-]{1,40}$/.test(key)) continue;
    if (
      typeof raw === "string" ||
      typeof raw === "number" ||
      typeof raw === "boolean"
    ) {
      result[key] =
        typeof raw === "string" ? raw.slice(0, 200) : raw;
      count += 1;
    }
  }
  return result;
}

export async function recordProductEvent(
  eventName: ProductEventName,
  options: {
    userId?: string | null;
    role?: "seeker" | "recruiter" | null;
    path?: string | null;
    visitorId?: string | null;
    properties?: Record<string, unknown>;
  } = {},
) {
  try {
    const userId = options.userId ?? null;
    const subjectRef = userId
      ? createHash("sha256").update(userId).digest("hex")
      : null;
    const visitorId =
      typeof options.visitorId === "string" &&
      /^[a-zA-Z0-9_-]{8,80}$/.test(options.visitorId)
        ? options.visitorId
        : null;
    await query(
      `INSERT INTO product_events
         (event_name, visitor_id, user_id, subject_ref, role, path, properties)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        eventName,
        visitorId,
        userId,
        subjectRef,
        options.role ?? null,
        options.path?.slice(0, 300) ?? null,
        JSON.stringify(sanitizeProperties(options.properties)),
      ],
    );
  } catch (error) {
    // 行为事件是辅助分析，不得影响业务成功响应；只记录安全错误名。
    logStructured("warn", "product_event_write_failed", {
      eventName,
      errorName: error instanceof Error ? error.name : "unknown error",
    });
  }
}

export function isProductEventName(value: unknown): value is ProductEventName {
  return (
    typeof value === "string" &&
    (PRODUCT_EVENT_NAMES as readonly string[]).includes(value)
  );
}
