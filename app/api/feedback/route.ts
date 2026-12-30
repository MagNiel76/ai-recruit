import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

import { query } from "@/lib/server/db";
import { isFeedbackEnabled } from "@/lib/server/feedback-policy";
import {
  ApiError,
  handleApiError,
  requireApiUser,
} from "@/lib/server/http";
import { recordProductEvent } from "@/lib/server/events";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CATEGORIES = new Set([
  "bug",
  "experience",
  "feature",
  "privacy",
  "other",
]);

function sanitizePagePath(value: unknown) {
  if (typeof value !== "string") return null;
  const path = value.split("?")[0]?.split("#")[0]?.trim() ?? "";
  if (!path.startsWith("/") || path.length > 200) return null;
  return path;
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!isFeedbackEnabled()) {
      throw new ApiError("FEEDBACK_DISABLED", "反馈入口当前未开启。", 404);
    }
    const user = await requireApiUser();
    await enforceRateLimit(
      `feedback:${user.id}`,
      10,
      60 * 60_000,
      "反馈提交过于频繁，",
    );

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("INVALID_REQUEST", "反馈内容无法读取。", 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new ApiError("INVALID_REQUEST", "反馈格式不正确。", 400);
    }
    const record = body as Record<string, unknown>;
    const category =
      typeof record.category === "string" ? record.category.trim() : "";
    if (!CATEGORIES.has(category)) {
      throw new ApiError("INVALID_REQUEST", "请选择反馈类型。", 400);
    }
    const message =
      typeof record.message === "string" ? record.message.trim() : "";
    if (message.length < 5 || message.length > 2000) {
      throw new ApiError(
        "INVALID_REQUEST",
        "反馈内容需在 5 到 2,000 个字符之间。",
        400,
      );
    }
    let rating: number | null = null;
    if (record.rating !== undefined && record.rating !== null && record.rating !== "") {
      if (
        typeof record.rating !== "number" ||
        !Number.isInteger(record.rating) ||
        record.rating < 1 ||
        record.rating > 5
      ) {
        throw new ApiError("INVALID_REQUEST", "评分必须是 1 到 5 的整数。", 400);
      }
      rating = record.rating;
    }
    const contactConsent = record.contactConsent === true;
    let contactEmail: string | null = null;
    if (contactConsent && typeof record.contactEmail === "string") {
      const candidate = record.contactEmail.trim().toLowerCase();
      if (candidate.length > 320 || (candidate && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate))) {
        throw new ApiError("INVALID_REQUEST", "联系邮箱格式不正确。", 400);
      }
      contactEmail = candidate || null;
    }
    const subjectRef = createHash("sha256").update(user.id).digest("hex");

    const inserted = await query<{ id: string }>(
      `INSERT INTO feedback_submissions (
         user_id, subject_ref, role, category, rating, message,
         page_path, contact_email, contact_consent
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        user.id,
        subjectRef,
        user.role,
        category,
        rating,
        message,
        sanitizePagePath(record.pagePath),
        contactConsent ? contactEmail : null,
        contactConsent,
      ],
    );
    await recordProductEvent("feedback_submitted", {
      userId: user.id,
      role: user.role,
      path: sanitizePagePath(record.pagePath),
      properties: { category },
    });
    return NextResponse.json(
      { ok: true, data: { id: inserted.rows[0]?.id } },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Feedback submit error",
      fallbackMessage: "反馈提交失败，请稍后重试。",
    });
  }
}
