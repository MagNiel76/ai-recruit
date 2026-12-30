import { analyzeResume } from "./analyze-resume";
import { ResumeParserError } from "./errors";
import { extractDocxText, extractPdfText } from "./extract-text";
import { parseStructuredResume } from "./parse-structured";
import {
  RESUME_MAX_FILE_SIZE,
  type ParsedResumeData,
  type ResumeFileType,
} from "./types";

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PDF_MIME = "application/pdf";

function sanitizeFileName(fileName: string) {
  const baseName = fileName.split(/[\\/]/).pop() ?? "resume";
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim();
  const safeName = cleaned || "resume";
  if (safeName.length <= 180) return safeName;
  const dotIndex = safeName.lastIndexOf(".");
  if (dotIndex <= 0) return safeName.slice(0, 180);
  const extension = safeName.slice(dotIndex);
  return `${safeName.slice(0, 180 - extension.length)}${extension}`;
}

function detectFileType(fileName: string): ResumeFileType {
  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith(".pdf")) return "pdf";
  if (lowerName.endsWith(".docx")) return "docx";

  if (lowerName.endsWith(".doc")) {
    throw new ResumeParserError(
      "UNSUPPORTED_FILE_TYPE",
      "暂不支持旧版 .doc 文件。请在 Word 中另存为 .docx 后重新上传。",
    );
  }

  throw new ResumeParserError(
    "UNSUPPORTED_FILE_TYPE",
    "仅支持 PDF 和 DOCX 格式的简历文件，请重新选择。",
  );
}

function validateSignature(buffer: Buffer, fileType: ResumeFileType) {
  if (fileType === "pdf") {
    const hasPdfHeader = buffer
      .subarray(0, 1024)
      .includes(Buffer.from("%PDF-", "ascii"));
    if (!hasPdfHeader) {
      throw new ResumeParserError(
        "INVALID_FILE_SIGNATURE",
        "文件内容与 .pdf 扩展名不一致，请确认上传的是有效的 PDF 文件。",
      );
    }
    return;
  }

  const isZip =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  const hasDocumentEntry = buffer.includes(
    Buffer.from("word/document.xml", "utf8"),
  );
  if (!isZip || !hasDocumentEntry) {
    throw new ResumeParserError(
      "INVALID_FILE_SIGNATURE",
      "文件内容与 .docx 扩展名不一致，请确认上传的是有效的 Word DOCX 文档。",
    );
  }
}

function validateDeclaredMimeType(
  mimeType: string,
  fileType: ResumeFileType,
) {
  const normalized = mimeType.trim().toLowerCase();
  if (!normalized || normalized === "application/octet-stream") return;

  const expected = fileType === "pdf" ? PDF_MIME : DOCX_MIME;
  if (normalized !== expected) {
    throw new ResumeParserError(
      "UNSUPPORTED_FILE_TYPE",
      `文件类型与 .${fileType} 扩展名不一致，请重新选择原始文件。`,
    );
  }
}

export async function parseResumeBuffer({
  buffer,
  fileName,
  mimeType,
}: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<ParsedResumeData> {
  const safeFileName = sanitizeFileName(fileName);
  const fileType = detectFileType(safeFileName);

  if (buffer.length === 0) {
    throw new ResumeParserError(
      "FILE_MISSING",
      "文件内容为空，请重新选择有效的简历文件。",
    );
  }

  if (buffer.length > RESUME_MAX_FILE_SIZE) {
    const sizeMb = (buffer.length / (1024 * 1024)).toFixed(1);
    throw new ResumeParserError(
      "FILE_TOO_LARGE",
      `文件大小为 ${sizeMb} MB，超过 10 MB 的大小限制，请压缩或拆分后重新上传。`,
    );
  }

  validateDeclaredMimeType(mimeType, fileType);
  validateSignature(buffer, fileType);

  try {
    const extraction =
      fileType === "pdf"
        ? await extractPdfText(buffer)
        : await extractDocxText(buffer);
    const structured = parseStructuredResume(extraction.text);
    const analysis = analyzeResume(structured, extraction.text);
    const warnings = [...extraction.warnings];

    if (
      structured.education.length === 0 &&
      structured.workExperience.length === 0 &&
      structured.projectExperience.length === 0 &&
      structured.skills.length === 0
    ) {
      warnings.push(
        "已提取到文字，但未识别到常见的简历章节标题。请查看原文并手动核对候选人信息。",
      );
    }

    return {
      fileName: safeFileName,
      fileType,
      fileSize: buffer.length,
      extractedText: extraction.text,
      characterCount: extraction.text.length,
      meta: {
        pageCount: extraction.pageCount,
        extractionMethod: fileType === "pdf" ? "unpdf" : "mammoth",
        analysisMethod: "rule-based",
      },
      structured,
      analysis,
      warnings,
    };
  } catch (error) {
    if (error instanceof ResumeParserError) throw error;
    throw new ResumeParserError(
      "PARSE_FAILED",
      "简历解析失败，请确认文件内容完整后重试。",
    );
  }
}
