"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  FileSearchIcon,
  FileTextIcon,
  MicIcon,
  SparklesIcon,
  TargetIcon,
} from "@/components/icons";
import { AlertTriangleIcon } from "@/components/workbench/resume-parser-icons";
import { ResumeCandidateProfile } from "@/components/workbench/resume-result-view";
import { SeekerResumeUpload } from "@/components/workbench/seeker-resume-upload";
import {
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";
import type {
  SeekerResumeDetail,
  SeekerResumeSummary,
} from "@/lib/seeker/types";

const aiPaths = [
  {
    title: "AI 简历诊断",
    description: "先看职业画像、优势、风险与面试准备重点，附带原文依据。",
    href: "/job-seekers/resume-analysis",
    icon: FileSearchIcon,
    tone: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  },
  {
    title: "AI 简历优化",
    description: "诊断表达问题，逐段给出修改前后对比。",
    href: "/job-seekers/resume-optimizer",
    icon: SparklesIcon,
    tone: "bg-blue-50 text-blue-700 ring-blue-100",
  },
  {
    title: "智能岗位匹配",
    description: "输入目标岗位，按同样透明的规则计算匹配度。",
    href: "/job-seekers/jobs",
    icon: TargetIcon,
    tone: "bg-cyan-50 text-cyan-700 ring-cyan-100",
  },
  {
    title: "AI 模拟面试",
    description: "根据目标岗位生成问题，逐题回答并获得反馈。",
    href: "/job-seekers/interview",
    icon: MicIcon,
    tone: "bg-navy-950 text-cyan-300 ring-navy-900",
  },
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SeekerResumeWorkspace({
  initialResumes,
  totalCount,
}: {
  initialResumes: SeekerResumeSummary[];
  totalCount?: number;
}) {
  const [resumes, setResumes] =
    useState<SeekerResumeSummary[]>(initialResumes);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, SeekerResumeDetail>>(
    {},
  );
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [justUploadedId, setJustUploadedId] = useState<string | null>(null);

  function handleUploaded(resume: SeekerResumeSummary) {
    setResumes((previous) => [resume, ...previous]);
    setExpandedId(null);
    setJustUploadedId(resume.id);
    setMessage(
      `简历「${resume.fileName}」已解析并保存。解析完成不等于 AI 已分析，下一步可以开始 AI 简历诊断。`,
    );
    setError(null);
  }

  async function toggleDetail(resumeId: string) {
    setError(null);
    if (expandedId === resumeId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(resumeId);
    if (details[resumeId]) return;
    setLoadingDetailId(resumeId);
    try {
      const response = await fetch(`/api/job-seekers/resumes/${resumeId}`);
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: SeekerResumeDetail }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "简历详情加载失败。"
            : "简历详情加载失败。",
        );
        setExpandedId(null);
        return;
      }
      setDetails((previous) => ({
        ...previous,
        [resumeId]: payload.data,
      }));
    } catch {
      setError("无法连接服务，请稍后重试。");
      setExpandedId(null);
    } finally {
      setLoadingDetailId(null);
    }
  }

  async function handleDelete(resume: SeekerResumeSummary) {
    if (deletingId) return;
    if (
      !window.confirm(
        `确定要删除简历「${resume.fileName}」吗？相关匹配记录和已保存的优化结果会一并删除；历史模拟面试会保留，但不再关联该简历。`,
      )
    ) {
      return;
    }
    setDeletingId(resume.id);
    setError(null);
      setMessage(null);
      setJustUploadedId(null);
    try {
      const response = await fetch(`/api/job-seekers/resumes/${resume.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
      } | null;
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error?.message || "简历删除失败，请稍后重试。");
      }
      setResumes((previous) =>
        previous.filter((item) => item.id !== resume.id),
      );
      setDetails((previous) => {
        const next = { ...previous };
        delete next[resume.id];
        return next;
      });
      if (expandedId === resume.id) setExpandedId(null);
      setMessage(`简历「${resume.fileName}」已删除。`);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "简历删除失败，请稍后重试。",
      );
    } finally {
      setDeletingId(null);
    }
  }

  const expandedResume = expandedId ? details[expandedId] : null;

  return (
    <div className="mt-6 space-y-5">
      {message ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{message}</span>
          {justUploadedId ? (
            <Link
              href={`/job-seekers/resume-analysis?resumeId=${justUploadedId}`}
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-800 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              开始 AI 诊断
              <ArrowRightIcon className="h-3 w-3" />
            </Link>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel className="p-5 sm:p-6 xl:col-span-5">
          <PanelHeader
            title="上传简历"
            description="解析真实文字并保存到当前求职者账号"
            action={<StatusBadge tone="blue">PDF / DOCX</StatusBadge>}
          />
          <div className="mt-5">
            <SeekerResumeUpload onUploaded={handleUploaded} />
          </div>
          <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-[11px] leading-5 text-blue-900/75">
            上传的原始文件与提取文字仅当前账号可访问。只有点击 AI
            优化、岗位匹配或面试模拟时，相关服务端接口才会调用 DeepSeek。
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6 xl:col-span-7">
          <PanelHeader
            title="从简历出发的 AI 工具"
            description="上传成功后，可在左侧简历卡片或以下入口使用真实 AI 功能"
            action={<StatusBadge tone="blue">服务端调用</StatusBadge>}
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-1">
            {aiPaths.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.title}
                  href={
                    resumes[0]
                      ? `${item.href}?resumeId=${resumes[0].id}`
                      : "/job-seekers/resume"
                  }
                  className="group flex items-center gap-3 rounded-2xl border border-slate-100 bg-[#fbfdff] p-4 transition-colors hover:border-blue-200 hover:bg-blue-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${item.tone}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-navy-950 group-hover:text-blue-700">
                      {item.title}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {item.description}
                    </p>
                  </div>
                  <ArrowRightIcon className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </Link>
              );
            })}
          </div>
        </Panel>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            我的简历
          </p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight text-navy-950 sm:text-2xl">
            已保存的简历文件
          </h2>
        </div>
        <StatusBadge tone="slate">共 {totalCount ?? resumes.length} 份</StatusBadge>
      </div>

      {resumes.length > 0 ? (
        <div className="space-y-4">
          {resumes.map((resume) => {
            const active = expandedId === resume.id;
            return (
              <Panel key={resume.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                      <FileTextIcon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-all text-base font-semibold text-navy-950">
                          {resume.fileName}
                        </h3>
                        <StatusBadge tone="emerald">
                          {resume.fileType.toUpperCase()} 已解析
                        </StatusBadge>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-600">
                        {resume.headline || "职位方向未识别"} ·{" "}
                        {resume.yearsLabel || "工作年限待核实"}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {formatFileSize(resume.fileSize)} ·{" "}
                        {resume.characterCount} 个字符 · 上传于{" "}
                        {formatDate(resume.createdAt)}
                      </p>
                      {resume.skills.length > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {resume.skills.slice(0, 8).map((skill) => (
                            <span
                              key={skill}
                              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-medium text-slate-600"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={loadingDetailId === resume.id}
                      onClick={() => void toggleDetail(resume.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      {loadingDetailId === resume.id
                        ? "正在加载…"
                        : active
                          ? "收起解析详情"
                          : "查看解析详情"}
                      <ChevronDownIcon
                        className={`h-3.5 w-3.5 transition-transform ${
                          active ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <a
                      href={`/api/job-seekers/resumes/${resume.id}/file`}
                      className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      下载原文件
                    </a>
                    <button
                      type="button"
                      disabled={deletingId === resume.id}
                      onClick={() => void handleDelete(resume)}
                      className="inline-flex items-center rounded-xl border border-rose-200 bg-white px-3 py-2 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {deletingId === resume.id ? "删除中…" : "删除"}
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  <Link
                    href={`/job-seekers/resume-analysis?resumeId=${resume.id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-navy-950 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  >
                    <FileSearchIcon className="h-3.5 w-3.5" />
                    AI 诊断这份简历
                  </Link>
                  <Link
                    href={`/job-seekers/resume-optimizer?resumeId=${resume.id}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <SparklesIcon className="h-3.5 w-3.5" />
                    AI 优化这份简历
                  </Link>
                  <Link
                    href={`/job-seekers/jobs?resumeId=${resume.id}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <TargetIcon className="h-3.5 w-3.5" />
                    去匹配岗位
                  </Link>
                  <Link
                    href={`/job-seekers/interview?resumeId=${resume.id}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <MicIcon className="h-3.5 w-3.5" />
                    AI 模拟面试
                  </Link>
                </div>
              </Panel>
            );
          })}
        </div>
      ) : (
        <Panel className="flex flex-col items-center justify-center px-5 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <BriefcaseIcon className="h-6 w-6" />
          </span>
          <p className="mt-4 text-base font-semibold text-navy-950">
            还没有保存的简历
          </p>
          <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
            在上方上传一份 PDF 或 DOCX 简历，解析后会保存到你的账号，并可用于 AI
            优化、岗位匹配和面试模拟。
          </p>
        </Panel>
      )}

      {expandedId ? (
        <Panel className="p-5 sm:p-6">
          <PanelHeader
            title="简历解析详情"
            description={
              expandedResume
                ? `${expandedResume.fileName} · 已提取 ${expandedResume.characterCount} 个字符`
                : "正在加载简历详情…"
            }
            action={<StatusBadge tone="blue">当前账号私有</StatusBadge>}
          />
          {expandedResume ? (
            <>
              <details className="group mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white" open>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 [&::-webkit-details-marker]:hidden">
                  查看提取的原始文本
                  <ChevronDownIcon className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                </summary>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words border-t border-slate-100 bg-[#fbfdff] px-4 py-3 font-sans text-xs leading-6 text-slate-600">
                  {expandedResume.parsed.extractedText}
                </pre>
              </details>
              <div className="mt-5">
                <ResumeCandidateProfile result={expandedResume.parsed} />
              </div>
            </>
          ) : (
            <div role="status" className="mt-5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs text-slate-500">
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600"
              />
              正在从当前账号加载简历解析结果…
            </div>
          )}
        </Panel>
      ) : null}
    </div>
  );
}
