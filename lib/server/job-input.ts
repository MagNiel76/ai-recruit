if (typeof window !== "undefined") {
  throw new Error("岗位输入校验模块不能在浏览器中运行。");
}

import {
  JD_MAX_DESCRIPTION_CHARS,
  JD_MAX_TITLE_CHARS,
  JD_MIN_DESCRIPTION_CHARS,
} from "@/lib/jd/types";
import type { RecruiterJobInput } from "@/lib/recruiters/types";
import { ApiError } from "./http";

function optionalString(value: unknown, maxLength: number) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError("INVALID_REQUEST", "岗位字段格式不正确。", 400);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw new ApiError(
      "INVALID_REQUEST",
      `岗位字段长度不能超过 ${maxLength} 个字符。`,
      400,
    );
  }
  return trimmed;
}

export function parseJobInput(
  body: unknown,
  defaultCompany: string | null,
): RecruiterJobInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST", "请求格式不正确。", 400);
  }
  const record = body as Record<string, unknown>;
  if (typeof record.title !== "string" || !record.title.trim()) {
    throw new ApiError("INVALID_REQUEST", "请填写岗位名称。", 400);
  }
  const title = record.title.trim();
  if (title.length > JD_MAX_TITLE_CHARS) {
    throw new ApiError(
      "INVALID_REQUEST",
      `岗位名称不能超过 ${JD_MAX_TITLE_CHARS} 个字符。`,
      400,
    );
  }

  const company =
    typeof record.company === "string" && record.company.trim()
      ? record.company.trim()
      : defaultCompany?.trim() ?? "";
  if (!company) {
    throw new ApiError("INVALID_REQUEST", "请填写公司或团队名称。", 400);
  }
  if (company.length > 120) {
    throw new ApiError("INVALID_REQUEST", "公司名称不能超过 120 个字符。", 400);
  }

  if (
    typeof record.rawDescription !== "string" ||
    !record.rawDescription.trim()
  ) {
    throw new ApiError("INVALID_REQUEST", "请填写岗位描述 JD。", 400);
  }
  const rawDescription = record.rawDescription.trim();
  if (
    rawDescription.length < JD_MIN_DESCRIPTION_CHARS ||
    rawDescription.length > JD_MAX_DESCRIPTION_CHARS
  ) {
    throw new ApiError(
      "INVALID_REQUEST",
      `岗位描述长度需为 ${JD_MIN_DESCRIPTION_CHARS} 到 ${JD_MAX_DESCRIPTION_CHARS} 个字符。`,
      400,
    );
  }

  const openings =
    record.openings === undefined ? 1 : Number(record.openings);
  if (!Number.isInteger(openings) || openings < 1 || openings > 100) {
    throw new ApiError("INVALID_REQUEST", "招聘人数需为 1 到 100 的整数。", 400);
  }

  return {
    title,
    company,
    department: optionalString(record.department, 80),
    location: optionalString(record.location, 80),
    employmentType: optionalString(record.employmentType, 40),
    salaryRange: optionalString(record.salaryRange, 80),
    openings,
    rawDescription,
  };
}
