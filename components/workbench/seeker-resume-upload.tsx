"use client";

import { useId, useRef, useState, type DragEvent } from "react";
import { UploadCloudIcon } from "@/components/workbench/resume-parser-icons";
import {
  RESUME_ACCEPT_ATTRIBUTE,
  RESUME_MAX_FILE_SIZE,
} from "@/lib/resume-parser/types";
import type {
  SeekerResumeSummary,
  SeekerResumeUploadResponse,
} from "@/lib/seeker/types";

const PDF_MIME = "application/pdf";
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function validateFile(file: File) {
  const lowerName = file.name.toLowerCase();
  const isPdf = lowerName.endsWith(".pdf");
  const isDocx = lowerName.endsWith(".docx");
  if (lowerName.endsWith(".doc")) {
    return "暂不支持旧版 .doc 文件。请在 Word 中另存为 .docx 后重新上传。";
  }
  if (!isPdf && !isDocx) {
    return "仅支持 PDF 和 DOCX 格式的简历文件，请重新选择。";
  }
  if (file.size === 0) return "文件内容为空，请重新选择有效的简历文件。";
  if (file.size > RESUME_MAX_FILE_SIZE) {
    return "文件超过 10 MB 的大小限制，请压缩或拆分后重新上传。";
  }
  const expectedMime = isPdf ? PDF_MIME : DOCX_MIME;
  const declaredMime = file.type.trim().toLowerCase();
  if (
    declaredMime &&
    declaredMime !== "application/octet-stream" &&
    declaredMime !== expectedMime
  ) {
    return "文件类型与扩展名不一致，请重新选择原始文件。";
  }
  return null;
}

export function SeekerResumeUpload({
  onUploaded,
  compact = false,
}: {
  onUploaded: (resume: SeekerResumeSummary) => void;
  compact?: boolean;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function uploadFile(file: File | null) {
    if (!file || isUploading) return;
    setError(null);
    const validation = validateFile(file);
    if (validation) {
      setError(validation);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setIsUploading(true);
    try {
      const form = new FormData();
      form.append("file", file, file.name);
      const response = await fetch("/api/job-seekers/resumes", {
        method: "POST",
        body: form,
      });
      let payload: SeekerResumeUploadResponse | null = null;
      try {
        payload = (await response.json()) as SeekerResumeUploadResponse;
      } catch {
        payload = null;
      }
      if (!payload) {
        setError("服务返回了无法识别的内容，请稍后重试。");
        return;
      }
      if (!response.ok || !payload.ok) {
        setError(
          !payload.ok
            ? payload.error.message
            : "简历上传失败，请稍后重试。",
        );
        return;
      }
      onUploaded(payload.data);
    } catch {
      setError("无法连接服务，请检查网络后重试。");
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    const file = event.dataTransfer.files?.[0] ?? null;
    void uploadFile(file);
  }

  const input = (
    <input
      ref={inputRef}
      id={inputId}
      type="file"
      accept={RESUME_ACCEPT_ATTRIBUTE}
      disabled={isUploading}
      onChange={(event) => void uploadFile(event.target.files?.[0] ?? null)}
      className="sr-only"
    />
  );

  if (compact) {
    return (
      <div>
        {input}
        <label
          htmlFor={inputId}
          className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/60 focus-within:ring-2 focus-within:ring-blue-600 focus-within:ring-offset-2 ${
            isUploading ? "pointer-events-none opacity-60" : ""
          }`}
        >
          {isUploading ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
          ) : (
            <UploadCloudIcon className="h-3.5 w-3.5 text-blue-600" />
          )}
          {isUploading ? "正在上传并解析…" : "上传新简历"}
        </label>
        {error ? (
          <p role="alert" className="mt-2 text-[11px] leading-5 text-amber-800">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      {input}
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          if (!isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex min-h-[190px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-7 text-center transition-colors focus-within:ring-2 focus-within:ring-blue-600 focus-within:ring-offset-2 ${
          isDragging
            ? "border-blue-500 bg-blue-50/80"
            : "border-blue-200 bg-gradient-to-br from-[#f4f8ff] to-white hover:border-blue-300 hover:bg-blue-50/40"
        } ${isUploading ? "pointer-events-none opacity-60" : ""}`}
      >
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm ring-1 ring-blue-100">
          {isUploading ? (
            <span
              aria-hidden="true"
              className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600 motion-reduce:animate-none"
            />
          ) : (
            <UploadCloudIcon className="h-6 w-6" />
          )}
        </span>
        <span className="mt-3 text-sm font-semibold text-navy-950">
          {isUploading
            ? "正在本机解析并保存简历…"
            : isDragging
              ? "松开鼠标即可上传"
              : "拖拽简历到这里，或点击选择文件"}
        </span>
        <span className="mt-1.5 text-xs text-slate-500">
          支持 PDF、DOCX · 单个文件不超过 10 MB
        </span>
      </label>
      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
