if (typeof window !== "undefined") {
  throw new Error(
    "简历上传服务端模块不能在浏览器中运行。",
  );
}

import { ResumeParserError } from "@/lib/resume-parser/errors";
import { parseResumeBuffer } from "@/lib/resume-parser/parse-resume";
import {
  RESUME_MAX_FILE_SIZE,
  type ParsedResumeData,
} from "@/lib/resume-parser/types";

export type ParsedResumeUpload = {
  parsed: ParsedResumeData;
  buffer: Buffer;
  fileName: string;
  mimeType: string;
};

export async function parseResumeUploadRequest(
  request: Request,
): Promise<ParsedResumeUpload> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new ResumeParserError(
      "INVALID_REQUEST",
      "请求格式不正确，请通过页面选择简历文件后上传。",
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "");
  if (
    Number.isFinite(contentLength) &&
    contentLength > RESUME_MAX_FILE_SIZE + 1024 * 1024
  ) {
    throw new ResumeParserError(
      "FILE_TOO_LARGE",
      "上传内容超过 10 MB 的文件大小限制，请压缩或拆分后重新上传。",
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw new ResumeParserError(
      "INVALID_REQUEST",
      "上传内容无法读取，请重新选择简历文件后重试。",
    );
  }

  const files = formData.getAll("file");
  if (files.length === 0) {
    throw new ResumeParserError("FILE_MISSING", "请选择要解析的简历文件。");
  }
  if (files.length > 1) {
    throw new ResumeParserError(
      "INVALID_REQUEST",
      "一次只能上传一个简历文件，请重新选择。",
    );
  }

  const entry = files[0];
  if (typeof entry === "string") {
    throw new ResumeParserError("FILE_MISSING", "请选择要解析的简历文件。");
  }
  if (entry.size === 0) {
    throw new ResumeParserError(
      "FILE_MISSING",
      "文件内容为空，请重新选择有效的简历文件。",
    );
  }

  const buffer = Buffer.from(await entry.arrayBuffer());
  const parsed = await parseResumeBuffer({
    buffer,
    fileName: entry.name,
    mimeType: entry.type,
  });

  return {
    parsed,
    buffer,
    fileName: entry.name,
    mimeType: entry.type,
  };
}
