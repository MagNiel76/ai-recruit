"use client";

import Link from "next/link";
import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  FileSearchIcon,
  FileTextIcon,
} from "@/components/icons";
import {
  AlertTriangleIcon,
  ShieldCheckIcon,
  UploadCloudIcon,
  XIcon,
} from "@/components/workbench/resume-parser-icons";
import {
  DemoNote,
  Panel,
  PanelHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/workbench/ui";
import {
  ResumeAnalysisGrid,
  ResumeCandidateProfile,
} from "@/components/workbench/resume-result-view";
import { ResumeAiAnalysisSection } from "@/components/workbench/resume-ai-analysis";
import {
  RESUME_ACCEPT_ATTRIBUTE,
  RESUME_MAX_FILE_SIZE,
  type ParsedResumeData,
} from "@/lib/resume-parser/types";
import type { RecruiterResumeImportResponse } from "@/lib/recruiters/types";

type UploadStatus = "idle" | "selected" | "uploading" | "success" | "error";

type UploadError = {
  code: string;
  message: string;
};

const statusMeta: Record<
  UploadStatus,
  { label: string; tone: BadgeTone }
> = {
  idle: { label: "等待上传", tone: "slate" },
  selected: { label: "待解析", tone: "blue" },
  uploading: { label: "解析中", tone: "cyan" },
  success: { label: "解析完成", tone: "emerald" },
  error: { label: "解析未完成", tone: "amber" },
};

const parseSteps = [
  {
    title: "提取真实文字",
    description: "读取 PDF 的文本层或 DOCX 的正文文字，并在左侧提供原文预览。",
  },
  {
    title: "规则识别字段",
    description: "依据章节标题、日期区间、联系方式等规则整理六类结构化信息。",
  },
  {
    title: "生成规则提示",
    description:
      "输出规则版优势、亮点与待核实信息；AI 深度分析需另行点击，解析时不会自动发送简历文字。",
  },
];

const analysisTopics = [
  "基本信息",
  "教育经历",
  "工作经历",
  "项目经历",
  "专业技能",
  "工作年限",
];

const PDF_MIME = "application/pdf";
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileKindLabel(file: File) {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".pdf")) return "PDF";
  if (lowerName.endsWith(".docx")) return "DOCX";
  return "文件";
}

function validateSelectedFile(file: File): UploadError | null {
  const lowerName = file.name.toLowerCase();
  const isPdf = lowerName.endsWith(".pdf");
  const isDocx = lowerName.endsWith(".docx");

  if (lowerName.endsWith(".doc")) {
    return {
      code: "CLIENT_VALIDATION",
      message: "暂不支持旧版 .doc 文件。请在 Word 中另存为 .docx 后重新上传。",
    };
  }
  if (!isPdf && !isDocx) {
    return {
      code: "CLIENT_VALIDATION",
      message: "仅支持 PDF 和 DOCX 格式的简历文件，请重新选择。",
    };
  }
  if (file.size === 0) {
    return {
      code: "CLIENT_VALIDATION",
      message: "文件内容为空，请重新选择有效的简历文件。",
    };
  }
  if (file.size > RESUME_MAX_FILE_SIZE) {
    return {
      code: "CLIENT_VALIDATION",
      message: `文件大小为 ${(file.size / (1024 * 1024)).toFixed(1)} MB，超过 10 MB 的大小限制，请压缩或拆分后重新上传。`,
    };
  }

  const expectedMime = isPdf ? PDF_MIME : DOCX_MIME;
  const declaredMime = file.type.trim().toLowerCase();
  if (
    declaredMime &&
    declaredMime !== "application/octet-stream" &&
    declaredMime !== expectedMime
  ) {
    return {
      code: "CLIENT_VALIDATION",
      message: `文件类型与 .${isPdf ? "pdf" : "docx"} 扩展名不一致，请重新选择原始文件。`,
    };
  }

  return null;
}

export function ResumeParserWorkspace() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [result, setResult] = useState<ParsedResumeData | null>(null);
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const [error, setError] = useState<UploadError | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const isUploading = status === "uploading";
  const badge = statusMeta[status];

  function clearInputValue() {
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function resetAll() {
    if (isUploading) return;
    setSelectedFile(null);
    setResult(null);
    setCandidateId(null);
    setError(null);
    setStatus("idle");
    setIsDragging(false);
    clearInputValue();
  }

  function selectFile(nextFile: File | null) {
    if (!nextFile || isUploading) return;
    const validationError = validateSelectedFile(nextFile);
    setResult(null);
    setCandidateId(null);

    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      setStatus("error");
      clearInputValue();
      return;
    }

    setSelectedFile(nextFile);
    setError(null);
    setStatus("selected");
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    event.target.value = "";
    selectFile(nextFile);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    const nextFile = event.dataTransfer.files?.[0] ?? null;
    if (nextFile) selectFile(nextFile);
  }

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    if (isUploading) return;
    event.dataTransfer.dropEffect = "copy";
    setIsDragging(true);
  }

  async function handleParse() {
    if (!selectedFile || isUploading) return;

    setStatus("uploading");
    setError(null);
    setResult(null);
    setCandidateId(null);

    const formData = new FormData();
    formData.append("file", selectedFile, selectedFile.name);

    try {
      const response = await fetch("/api/recruiters/resumes/import", {
        method: "POST",
        body: formData,
      });

      let payload: RecruiterResumeImportResponse | null = null;
      try {
        payload = (await response.json()) as RecruiterResumeImportResponse;
      } catch {
        payload = null;
      }

      if (!payload) {
        setError({
          code: "PARSE_FAILED",
          message: "服务返回了无法识别的内容，请稍后重新尝试。",
        });
        setStatus("error");
        return;
      }

      if (!response.ok || !payload.ok) {
        if (!payload.ok) {
          setError({ code: payload.error.code, message: payload.error.message });
        } else {
          setError({
            code: "PARSE_FAILED",
            message: "简历解析失败，请确认文件内容完整后重试。",
          });
        }
        setStatus("error");
        return;
      }

      setCandidateId(payload.candidateId);
      setResult(payload.data);
      setStatus("success");
    } catch {
      setError({
        code: "NETWORK_ERROR",
        message:
          "无法连接解析服务，请检查网络后重新尝试。",
      });
      setStatus("error");
    }
  }

  const emptyTitle = isUploading
    ? "正在读取并整理简历…"
    : status === "selected"
      ? "简历已准备好，等待开始解析"
      : status === "error"
        ? "等待重新上传有效简历"
        : "解析后的候选人档案会显示在这里";

  const emptyDescription = isUploading
    ? "正在本机提取文字并应用规则分析，大文件可能需要稍等片刻。"
    : status === "selected"
      ? "点击左侧「开始解析」，系统会提取真实文字并自动整理候选人档案。"
      : status === "error"
        ? "请根据左侧提示调整文件后重新上传。解析失败的文件不会保存。"
        : "上传并解析一份 PDF 或 DOCX 简历后，系统会展示基本信息、教育经历、工作经历、项目经历、专业技能与工作年限。";

  return (
    <>
      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="contents xl:flex xl:flex-col xl:gap-5 xl:col-span-5">
          <Panel className="relative order-1 overflow-hidden p-5 sm:p-6">
            <div
              aria-hidden="true"
              className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-blue-50 blur-2xl"
            />
            <div className="relative">
              <PanelHeader
                title="上传简历"
                description="支持 PDF 与 DOCX，单个文件不超过 10 MB"
                action={<StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>}
              />

              {status === "success" && selectedFile && result ? (
                <>
                  <div className="mt-5 rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50/70 via-white to-white p-4">
                    <div className="flex items-start gap-3">
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-emerald-600 shadow-sm ring-1 ring-emerald-100">
                        <FileTextIcon className="h-6 w-6" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          title={selectedFile.name}
                          className="truncate text-sm font-semibold text-navy-950"
                        >
                          {selectedFile.name}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {getFileKindLabel(selectedFile)} ·{" "}
                          {formatFileSize(selectedFile.size)}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          <span>
                            提取文字{" "}
                            <strong className="font-semibold text-navy-950">
                              {result.characterCount}
                            </strong>{" "}
                            个字符
                          </span>
                          {result.meta.pageCount !== null ? (
                            <span>共 {result.meta.pageCount} 页</span>
                          ) : null}
                          <span>
                            提取方式：
                            {result.fileType === "pdf"
                              ? "PDF 文本层"
                              : "DOCX 正文"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {candidateId ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-[11px] leading-5 text-emerald-800">
                        <span>
                          已保存到当前账号的候选人库，可继续查看或分析。
                        </span>
                        <Link
                          href={`/recruiters/candidates/${candidateId}#ai-analysis`}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-800 transition-colors hover:text-emerald-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                        >
                          查看候选人并开始 AI 深析
                          <ArrowRightIcon className="h-3 w-3" />
                        </Link>
                      </div>
                    ) : null}

                    <details className="group mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 [&::-webkit-details-marker]:hidden">
                        查看提取的原始文本
                        <ChevronDownIcon className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                      </summary>
                      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-t border-slate-100 bg-[#fbfdff] px-4 py-3 font-sans text-xs leading-6 text-slate-600">
                        {result.extractedText}
                      </pre>
                    </details>
                  </div>

                  <button
                    type="button"
                    onClick={resetAll}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-all duration-200 hover:border-blue-200 hover:bg-blue-50/50 hover:text-navy-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
                  >
                    <UploadCloudIcon className="h-4 w-4" />
                    上传另一份简历
                  </button>
                </>
              ) : (
                <>
                  <input
                    ref={fileInputRef}
                    id="resume-file-input"
                    type="file"
                    accept={RESUME_ACCEPT_ATTRIBUTE}
                    onChange={handleInputChange}
                    disabled={isUploading}
                    className="sr-only"
                  />
                  <label
                    htmlFor="resume-file-input"
                    onDragOver={handleDragOver}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`mt-5 flex min-h-[190px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-7 text-center transition-colors duration-200 focus-within:ring-2 focus-within:ring-blue-600 focus-within:ring-offset-2 motion-reduce:transition-none ${
                      isDragging
                        ? "border-blue-500 bg-blue-50/80"
                        : "border-blue-200 bg-gradient-to-br from-[#f4f8ff] to-white hover:border-blue-300 hover:bg-blue-50/40"
                    } ${isUploading ? "pointer-events-none opacity-60" : ""}`}
                  >
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm ring-1 ring-blue-100">
                      <UploadCloudIcon className="h-6 w-6" />
                    </span>
                    <span className="mt-3 text-sm font-semibold text-navy-950">
                      {isDragging
                        ? "松开鼠标即可选择这份简历"
                        : "拖拽简历到这里，或点击选择文件"}
                    </span>
                    <span className="mt-1.5 text-xs text-slate-500">
                      支持 PDF、DOCX · 单个文件不超过 10 MB
                    </span>
                  </label>

                  {selectedFile ? (
                    <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-[#fbfdff] p-3.5">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-blue-700 shadow-sm ring-1 ring-blue-100">
                        <FileTextIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          title={selectedFile.name}
                          className="truncate text-sm font-semibold text-navy-950"
                        >
                          {selectedFile.name}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {getFileKindLabel(selectedFile)} ·{" "}
                          {formatFileSize(selectedFile.size)}
                        </p>
                      </div>
                      {!isUploading ? (
                        <button
                          type="button"
                          aria-label="移除已选择文件"
                          onClick={resetAll}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                        >
                          <XIcon className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {error ? (
                    <div
                      role="alert"
                      className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900"
                    >
                      <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">解析未完成</p>
                        <p className="mt-1 text-xs leading-5 text-amber-900/80">
                          {error.message}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {selectedFile ? (
                    <button
                      type="button"
                      onClick={handleParse}
                      disabled={isUploading}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all duration-200 hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none"
                    >
                      {isUploading ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"
                          />
                          正在解析简历…
                        </>
                      ) : (
                        <>
                          <UploadCloudIcon className="h-4 w-4" />
                          {status === "error" ? "重新解析" : "开始解析"}
                        </>
                      )}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </Panel>

          <Panel className="order-3 p-5 sm:p-6">
            <PanelHeader
              title="解析方式"
              description="真实文本提取 + 本地规则整理"
            />
            <ol className="mt-4 space-y-4">
              {parseSteps.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy-950 text-xs font-semibold text-white">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-navy-950">
                      {step.title}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs leading-5 text-blue-900/75">
              <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <p>
                文件解析在本机服务端完成，解析结果会保存到当前招聘方账号；只有点击
                AI 深度分析时，提取的简历文字才会发送给 DeepSeek 官方 API。
              </p>
            </div>
          </Panel>
        </div>

        <Panel className="order-2 p-5 sm:p-6 xl:order-none xl:col-span-7">
          <PanelHeader
            title="候选人档案"
            description={
              result
                ? `${result.fileName} · 已提取 ${result.characterCount} 个字符`
                : "解析后的结构化信息会显示在这里"
            }
            action={
              result ? (
                <StatusBadge tone="blue">规则提取结果</StatusBadge>
              ) : null
            }
          />

          {result ? (
            <ResumeCandidateProfile result={result} />
          ) : (
            <div
              className={`mt-5 flex min-h-[470px] flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-12 text-center ${
                isUploading
                  ? "border-blue-200 bg-blue-50/40"
                  : "border-slate-200 bg-[#fbfdff]"
              }`}
            >
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm ring-1 ring-blue-100">
                {isUploading ? (
                  <span
                    aria-hidden="true"
                    className="h-7 w-7 animate-spin rounded-full border-[3px] border-blue-100 border-t-blue-600 motion-reduce:animate-none"
                  />
                ) : (
                  <FileSearchIcon className="h-7 w-7" />
                )}
              </span>
              <p className="mt-4 text-base font-semibold text-navy-950">
                {emptyTitle}
              </p>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                {emptyDescription}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {analysisTopics.map((topic) => (
                  <span
                    key={topic}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-500"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>

      {result && candidateId ? (
        <ResumeAiAnalysisSection candidateId={candidateId} />
      ) : null}

      {result ? <ResumeAnalysisGrid analysis={result.analysis} /> : null}

      <div className="mt-6">
        <DemoNote>
          上传成功后，简历、结构化字段与候选档案会保存到当前招聘方账号；规则分析仅作初筛，AI
          深度分析由服务端真实调用 DeepSeek 按需生成并保存，可能存在偏差，请结合原简历和面试人工复核。
        </DemoNote>
      </div>
    </>
  );
}
