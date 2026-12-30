import { NextResponse } from "next/server";

import { ApiError, handleApiError, requireApiUser } from "@/lib/server/http";
import { query } from "@/lib/server/db";
import { isValidUuid } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function contentDisposition(fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireApiUser("recruiter");
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      throw new ApiError("RESUME_NOT_FOUND", "简历不存在。", 404);
    }
    const result = await query<{
      file_name: string;
      mime_type: string;
      file_bytes: Buffer;
    }>(
      `SELECT file_name, mime_type, file_bytes
       FROM resumes
       WHERE id = $1 AND owner_id = $2
       LIMIT 1`,
      [id, user.id],
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiError(
        "RESUME_NOT_FOUND",
        "简历不存在或当前账号无权访问。",
        404,
      );
    }

    return new NextResponse(new Uint8Array(row.file_bytes), {
      status: 200,
      headers: {
        "Content-Type": row.mime_type || "application/octet-stream",
        "Content-Disposition": contentDisposition(row.file_name),
        "Content-Length": String(row.file_bytes.length),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error, {
      logLabel: "Recruiter resume file error",
      fallbackMessage: "简历文件下载失败，请稍后重试。",
    });
  }
}
