import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { ResumeParserError } from "./errors";
import {
  RESUME_MAX_DOCX_COMPRESSION_RATIO,
  RESUME_MAX_DOCX_ENTRIES,
  RESUME_MAX_DOCX_UNCOMPRESSED_BYTES,
  RESUME_MAX_EXTRACTED_CHARS,
  RESUME_MAX_PDF_PAGES,
} from "./types";

export type TextExtractionResult = {
  text: string;
  pageCount: number | null;
  warnings: string[];
};

function normalizeExtractedText(raw: string) {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\u00a0|\u3000/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function hasMeaningfulText(text: string) {
  return text.replace(/[\s\u3000]/g, "").length >= 10;
}

function getErrorName(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "name" in error &&
    typeof error.name === "string"
  ) {
    return error.name;
  }
  return "";
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "";
}

function assertExtractedTextWithinLimit(text: string) {
  if (text.length > RESUME_MAX_EXTRACTED_CHARS) {
    throw new ResumeParserError(
      "FILE_TOO_LARGE",
      `提取到的文字超过 ${RESUME_MAX_EXTRACTED_CHARS.toLocaleString("zh-CN")} 个字符，请精简简历内容后重新上传。`,
    );
  }
}

/**
 * 在交给 mammoth 解压前检查 DOCX 的 ZIP 中央目录，拒绝异常压缩比、
 * 超大解压总量或过多条目，降低 zip-bomb 风险。
 */
function validateDocxArchive(buffer: Buffer) {
  const EOCD_SIGNATURE = 0x06054b50;
  const CENTRAL_SIGNATURE = 0x02014b50;
  const maxEocdSearch = Math.min(buffer.length, 65_557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= buffer.length - maxEocdSearch; i -= 1) {
    if (i >= 0 && buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new ResumeParserError(
      "CORRUPTED_FILE",
      "DOCX 文件结构不完整，无法安全解析。",
    );
  }
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const directorySize = buffer.readUInt32LE(eocdOffset + 12);
  const directoryOffset = buffer.readUInt32LE(eocdOffset + 16);
  if (
    entryCount > RESUME_MAX_DOCX_ENTRIES ||
    directoryOffset + directorySize > buffer.length
  ) {
    throw new ResumeParserError(
      "FILE_TOO_LARGE",
      "DOCX 内部条目异常或过多，已拒绝解析以保护服务。",
    );
  }

  let cursor = directoryOffset;
  let totalUncompressed = 0;
  let totalCompressed = 0;
  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > directoryOffset + directorySize) {
      throw new ResumeParserError("CORRUPTED_FILE", "DOCX 目录结构异常。");
    }
    if (buffer.readUInt32LE(cursor) !== CENTRAL_SIGNATURE) {
      throw new ResumeParserError("CORRUPTED_FILE", "DOCX 目录签名异常。");
    }
    const compressed = buffer.readUInt32LE(cursor + 20);
    const uncompressed = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    if (
      compressed === 0xffffffff ||
      uncompressed === 0xffffffff
    ) {
      throw new ResumeParserError(
        "FILE_TOO_LARGE",
        "DOCX 使用了不受支持的 ZIP64 结构，已拒绝解析。",
      );
    }
    totalCompressed += compressed;
    totalUncompressed += uncompressed;
    if (
      totalUncompressed > RESUME_MAX_DOCX_UNCOMPRESSED_BYTES ||
      (totalCompressed > 0 &&
        totalUncompressed / Math.max(1, totalCompressed) >
          RESUME_MAX_DOCX_COMPRESSION_RATIO)
    ) {
      throw new ResumeParserError(
        "FILE_TOO_LARGE",
        "DOCX 解压后内容异常过大或压缩比异常，已拒绝解析。",
      );
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
}

export async function extractPdfText(
  buffer: Buffer,
): Promise<TextExtractionResult> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;

  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer), {
      verbosity: 0,
      maxImageSize: 16_777_216,
    });
  } catch (error) {
    const name = getErrorName(error);
    const message = getErrorMessage(error);
    if (name === "PasswordException" || /password/i.test(message)) {
      throw new ResumeParserError(
        "ENCRYPTED_PDF",
        "该 PDF 已加密或需要密码，暂时无法解析。请移除密码保护后重试。",
      );
    }
    throw new ResumeParserError(
      "CORRUPTED_FILE",
      "PDF 文件无法打开，可能已损坏或格式不完整。",
    );
  }

  try {
    const pageCount = pdf.numPages;
    const pages = Array.from(
      { length: Math.min(pageCount, RESUME_MAX_PDF_PAGES) },
      (_, index) => index + 1,
    );
    const result = await extractText(pdf, {
      mergePages: true,
      pages,
    });
    const text = normalizeExtractedText(
      Array.isArray(result.text) ? result.text.join("\n") : result.text,
    );
    assertExtractedTextWithinLimit(text);

    if (!hasMeaningfulText(text)) {
      throw new ResumeParserError(
        "NO_TEXT",
        "未能从 PDF 中提取到文字。该文件可能是扫描件或图片型 PDF，当前版本暂不支持 OCR。",
      );
    }

    const warnings =
      pageCount > RESUME_MAX_PDF_PAGES
        ? [
            `PDF 共 ${pageCount} 页，当前仅解析前 ${RESUME_MAX_PDF_PAGES} 页。`,
          ]
        : [];

    return { text, pageCount, warnings };
  } catch (error) {
    if (error instanceof ResumeParserError) throw error;
    const name = getErrorName(error);
    const message = getErrorMessage(error);
    if (name === "PasswordException" || /password/i.test(message)) {
      throw new ResumeParserError(
        "ENCRYPTED_PDF",
        "该 PDF 已加密或需要密码，暂时无法解析。请移除密码保护后重试。",
      );
    }
    throw new ResumeParserError(
      "CORRUPTED_FILE",
      "PDF 内容解析失败，可能文件已损坏或内部结构不完整。",
    );
  } finally {
    try {
      await pdf.loadingTask.destroy();
    } catch {
      // 清理失败不影响已经返回的结果。
    }
  }
}

export async function extractDocxText(
  buffer: Buffer,
): Promise<TextExtractionResult> {
  try {
    validateDocxArchive(buffer);
    const result = await mammoth.extractRawText({ buffer });
    const text = normalizeExtractedText(result.value ?? "");
    assertExtractedTextWithinLimit(text);

    if (!hasMeaningfulText(text)) {
      throw new ResumeParserError(
        "NO_TEXT",
        "未能从 DOCX 中提取到文字，请确认文档包含可读取的正文内容。",
      );
    }

    return { text, pageCount: null, warnings: [] };
  } catch (error) {
    if (error instanceof ResumeParserError) throw error;
    throw new ResumeParserError(
      "CORRUPTED_FILE",
      "DOCX 文件无法读取，可能已损坏或不是有效的 Word 文档。",
    );
  }
}
