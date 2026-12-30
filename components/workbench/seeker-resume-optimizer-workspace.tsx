"use client";

import { useRef, useState } from "react";
import {
  AlertTriangleIcon,
  ShieldCheckIcon,
} from "@/components/workbench/resume-parser-icons";
import { SeekerResumeUpload } from "@/components/workbench/seeker-resume-upload";
import { NextStepPanel } from "@/components/workbench/next-step-panel";
import { LoadMoreButton } from "@/components/workbench/load-more-button";
import {
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";
import { SparklesIcon } from "@/components/icons";
import type {
  ResumeOptimizationData,
  ResumeOptimizationSection,
} from "@/lib/seeker-ai/types";
import type {
  SeekerOptimizationRecord,
  SeekerResumeSummary,
} from "@/lib/seeker/types";

const sectionTones: Record<
  ResumeOptimizationSection,
  "blue" | "cyan" | "emerald" | "amber" | "slate"
> = {
  个人简介: "blue",
  工作经历: "cyan",
  项目经历: "emerald",
  技能: "blue",
  教育经历: "slate",
  其他: "slate",
};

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

function buildOptimizationMarkdown(data: ResumeOptimizationData) {
  const lines = [
    "# 简历优化建议",
    "",
    "> 以下内容为表达建议，尚未写入或替换原简历。请确认真实后再自行修改。",
    "",
    "## 整体诊断",
    "",
    data.analysis.overallDiagnosis,
    "",
    "## 逐段建议",
    "",
  ];
  data.analysis.changes.forEach((change, index) => {
    lines.push(
      `### ${index + 1}. ${change.title}（${change.section}）`,
      "",
      `**原表达问题：** ${change.issue}`,
      "",
      "**修改前：**",
      "",
      change.original,
      "",
      "**修改后建议：**",
      "",
      change.revised,
      "",
      `**修改理由：** ${change.reason}`,
      "",
    );
  });
  lines.push("## 需要本人确认的信息", "");
  if (data.analysis.missingInfoToConfirm.length === 0) {
    lines.push("AI 未提出额外的事项。仍请确认所有修改与真实经历一致。");
  } else {
    data.analysis.missingInfoToConfirm.forEach((item, index) => {
      lines.push(`${index + 1}. ${item}`);
    });
  }
  return `${lines.join("\n")}\n`;
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!copied) throw new Error("copy failed");
}

export function SeekerResumeOptimizerWorkspace({
  initialResumes,
  initialResumeId,
  initialOptimization,
  initialOptimizationHistory,
}: {
  initialResumes: SeekerResumeSummary[];
  initialResumeId: string | null;
  initialOptimization: SeekerOptimizationRecord | null;
  initialOptimizationHistory: SeekerOptimizationRecord[];
}) {
  const [resumes, setResumes] =
    useState<SeekerResumeSummary[]>(initialResumes);
  const [selectedResumeId, setSelectedResumeId] = useState(
    initialResumeId ?? initialResumes[0]?.id ?? "",
  );
  const [targetRole, setTargetRole] = useState("");
  const [targetDescription, setTargetDescription] = useState("");
  const [optimizationData, setOptimizationData] =
    useState<ResumeOptimizationData | null>(
      initialOptimization?.data ?? null,
    );
  const [optimizationCreatedAt, setOptimizationCreatedAt] = useState<
    string | null
  >(initialOptimization?.createdAt ?? null);
  const [optimizationHistory, setOptimizationHistory] =
    useState<SeekerOptimizationRecord[]>(initialOptimizationHistory);
  const [selectedOptimizationId, setSelectedOptimizationId] = useState<
    string | null
  >(initialOptimization?.id ?? null);
  const [optimizationMessage, setOptimizationMessage] = useState<
    string | null
  >(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [deletingOptimizationId, setDeletingOptimizationId] = useState<
    string | null
  >(null);
  const [isLoadingLatest, setIsLoadingLatest] = useState(false);
  const [isLoadingMoreHistory, setIsLoadingMoreHistory] = useState(false);
  const [hasMoreOptimizationHistory, setHasMoreOptimizationHistory] =
    useState(initialOptimizationHistory.length >= 20);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestRequestSequence = useRef(0);

  function handleUploaded(resume: SeekerResumeSummary) {
    setResumes((previous) => [resume, ...previous]);
    setSelectedResumeId(resume.id);
    setOptimizationData(null);
    setOptimizationCreatedAt(null);
    setOptimizationHistory([]);
    setHasMoreOptimizationHistory(false);
    setSelectedOptimizationId(null);
    setOptimizationMessage(null);
    setError(null);
  }

  async function handleResumeChange(resumeId: string) {
    setSelectedResumeId(resumeId);
    setOptimizationData(null);
    setOptimizationCreatedAt(null);
    setOptimizationHistory([]);
    setHasMoreOptimizationHistory(false);
    setSelectedOptimizationId(null);
    setOptimizationMessage(null);
    setError(null);
    const sequence = ++latestRequestSequence.current;
    setIsLoadingLatest(true);
    try {
      const response = await fetch(
        `/api/job-seekers/resume-optimizer?resumeId=${encodeURIComponent(resumeId)}`,
      );
      const payload = (await response.json().catch(() => null)) as
        | {
            ok: true;
            data: SeekerOptimizationRecord | null;
            history: SeekerOptimizationRecord[];
          }
        | { ok: false; error?: { message?: string } }
        | null;
      if (sequence !== latestRequestSequence.current) return;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "历史优化结果加载失败。"
            : "历史优化结果加载失败。",
        );
        return;
      }
      setOptimizationData(payload.data?.data ?? null);
      setOptimizationCreatedAt(payload.data?.createdAt ?? null);
      setOptimizationHistory(payload.history ?? []);
      setHasMoreOptimizationHistory((payload.history ?? []).length >= 20);
      setSelectedOptimizationId(payload.history?.[0]?.id ?? null);
    } catch {
      if (sequence === latestRequestSequence.current) {
        setError("无法连接服务，请稍后重试。");
      }
    } finally {
      if (sequence === latestRequestSequence.current) {
        setIsLoadingLatest(false);
      }
    }
  }

  async function handleLoadMoreOptimizationHistory() {
    if (isLoadingMoreHistory || isLoadingLatest || !selectedResumeId) return;
    setIsLoadingMoreHistory(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/job-seekers/resume-optimizer?resumeId=${encodeURIComponent(selectedResumeId)}&limit=20&offset=${optimizationHistory.length}`,
      );
      const payload = (await response.json().catch(() => null)) as
        | {
            ok: true;
            data: SeekerOptimizationRecord | null;
            history: SeekerOptimizationRecord[];
          }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "更多优化历史加载失败，请稍后重试。"
            : "更多优化历史加载失败，请稍后重试。",
        );
        return;
      }
      const incoming = payload.history ?? [];
      setOptimizationHistory((previous) => [
        ...previous,
        ...incoming.filter(
          (item) => !previous.some((existing) => existing.id === item.id),
        ),
      ]);
      setHasMoreOptimizationHistory(incoming.length === 20);
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setIsLoadingMoreHistory(false);
    }
  }

  async function handleOptimize() {
    if (isOptimizing) return;
    setError(null);
    setOptimizationMessage(null);
    if (!selectedResumeId) {
      setError("请先选择或上传一份简历。");
      return;
    }
    const role = targetRole.trim();
    const description = targetDescription.trim();
    if (role.length > 120) {
      setError("目标岗位名称不能超过 120 个字符。");
      return;
    }
    if (description.length > 15_000) {
      setError("目标岗位描述不能超过 15,000 个字符。");
      return;
    }

    setIsOptimizing(true);
    try {
      const response = await fetch("/api/job-seekers/resume-optimizer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeId: selectedResumeId,
          targetRole: role || undefined,
          targetDescription: description || undefined,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: ResumeOptimizationData; recordId: string }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "AI 简历优化失败，请稍后重试。"
            : "AI 简历优化失败，请稍后重试。",
        );
        return;
      }
      const savedAt = new Date().toISOString();
      const record: SeekerOptimizationRecord = {
        id: payload.recordId,
        resumeId: selectedResumeId,
        data: payload.data,
        createdAt: savedAt,
      };
      setOptimizationHistory((previous) => [
        record,
        ...previous.filter((item) => item.id !== record.id),
      ]);
      setSelectedOptimizationId(record.id);
      setOptimizationData(payload.data);
      setOptimizationCreatedAt(savedAt);
      setOptimizationMessage("新的优化结果已保存到历史记录。");
      latestRequestSequence.current += 1;
    } catch {
      setError("无法连接服务，请检查网络后重试。");
    } finally {
      setIsOptimizing(false);
    }
  }

  function showOptimizationRecord(record: SeekerOptimizationRecord) {
    if (isOptimizing || isLoadingLatest || deletingOptimizationId) return;
    setSelectedOptimizationId(record.id);
    setOptimizationData(record.data);
    setOptimizationCreatedAt(record.createdAt);
    setOptimizationMessage(null);
    setError(null);
  }

  async function handleDeleteOptimization(record: SeekerOptimizationRecord) {
    if (isOptimizing || isLoadingLatest || deletingOptimizationId) return;
    if (
      !window.confirm(
        "确定删除这条历史优化结果吗？删除后无法恢复，其他记录不受影响。",
      )
    ) {
      return;
    }
    setDeletingOptimizationId(record.id);
    setError(null);
    setOptimizationMessage(null);
    try {
      const response = await fetch(
        `/api/job-seekers/resume-optimizer/${record.id}`,
        { method: "DELETE" },
      );
      const payload = (await response.json().catch(() => null)) as
        | { ok: true }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "历史优化结果删除失败，请稍后重试。"
            : "历史优化结果删除失败，请稍后重试。",
        );
        return;
      }
      const remaining = optimizationHistory.filter(
        (item) => item.id !== record.id,
      );
      setOptimizationHistory(remaining);
      if (selectedOptimizationId === record.id) {
        const next = remaining[0] ?? null;
        setSelectedOptimizationId(next?.id ?? null);
        setOptimizationData(next?.data ?? null);
        setOptimizationCreatedAt(next?.createdAt ?? null);
      }
      setOptimizationMessage("该条历史优化结果已删除。");
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setDeletingOptimizationId(null);
    }
  }

  async function handleCopy(text: string, key: string) {
    setCopyError(null);
    try {
      await copyText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2500);
    } catch {
      setCopiedKey(null);
      setCopyError("复制失败，请手动选择文本复制，或下载 Markdown 文件。");
    }
  }

  function handleDownloadAdvisory() {
    if (!optimizationData) return;
    const blob = new Blob([buildOptimizationMarkdown(optimizationData)], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `resume-optimization-${selectedResumeId.slice(0, 8) || "suggestions"}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const selectedResume = resumes.find((item) => item.id === selectedResumeId);

  return (
    <div className="mt-6 space-y-5">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {optimizationMessage ? (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-800"
        >
          {optimizationMessage}
        </div>
      ) : null}

      {optimizationHistory.length > 0 ? (
        <Panel className="p-5 sm:p-6">
          <PanelHeader
            title="优化历史"
            description="当前简历已保存的 AI 优化结果，可切换查看或删除单条记录"
            action={
              <StatusBadge tone="slate">
                {optimizationHistory.length} 条
              </StatusBadge>
            }
          />
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {optimizationHistory.map((record) => {
              const active = record.id === selectedOptimizationId;
              const deleting = deletingOptimizationId === record.id;
              return (
                <div
                  key={record.id}
                  className={`flex items-center gap-1.5 rounded-2xl border p-2 ${
                    active
                      ? "border-blue-300 bg-blue-50/60"
                      : "border-slate-100 bg-[#fbfdff]"
                  }`}
                >
                  <button
                    type="button"
                    disabled={
                      isOptimizing ||
                      isLoadingLatest ||
                      deletingOptimizationId !== null
                    }
                    onClick={() => showOptimizationRecord(record)}
                    aria-label={`查看 ${formatDate(record.createdAt)} 的优化历史`}
                    className="min-w-0 flex-1 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-wait disabled:opacity-60"
                  >
                    <span className="block text-xs font-semibold text-navy-950">
                      {record.data.analysis.changes.length} 处表达优化
                    </span>
                    <span className="mt-1 block text-[10px] leading-5 text-slate-500">
                      {formatDate(record.createdAt)} · {record.data.meta.model}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      isOptimizing ||
                      isLoadingLatest ||
                      deletingOptimizationId !== null
                    }
                    onClick={() => void handleDeleteOptimization(record)}
                    aria-label={`删除 ${formatDate(record.createdAt)} 的优化历史`}
                    className="shrink-0 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    {deleting ? "删除中…" : "删除"}
                  </button>
                </div>
              );
            })}
          </div>
          <LoadMoreButton
            hasMore={hasMoreOptimizationHistory}
            isLoading={isLoadingMoreHistory}
            onClick={() => void handleLoadMoreOptimizationHistory()}
            label="加载更多优化历史"
          />
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel className="p-5 sm:p-6 xl:col-span-4">
          <PanelHeader
            title="选择简历与目标"
            description="DeepSeek 只改写表达，不新增经历、技能或数字"
            action={<StatusBadge tone="blue">不虚构事实</StatusBadge>}
          />

          <div className="mt-5 space-y-4">
            <div>
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="optimizer-resume-select"
                  className="text-xs font-semibold text-slate-700"
                >
                  要优化的简历
                </label>
                <SeekerResumeUpload compact onUploaded={handleUploaded} />
              </div>
              <select
                id="optimizer-resume-select"
                value={selectedResumeId}
                disabled={isOptimizing || resumes.length === 0}
                onChange={(event) => void handleResumeChange(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
              >
                {resumes.length === 0 ? (
                  <option value="">暂无已保存简历</option>
                ) : null}
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.name} · {resume.fileName}
                  </option>
                ))}
              </select>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  {selectedResume
                    ? `${selectedResume.characterCount} 字符 · ${selectedResume.fileType.toUpperCase()}`
                    : "请先上传一份简历"}
                </span>
              </div>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                目标岗位（选填）
              </span>
              <input
                value={targetRole}
                onChange={(event) => setTargetRole(event.target.value)}
                maxLength={120}
                placeholder="例如：高级数据分析师"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                目标岗位描述（选填）
              </span>
              <textarea
                value={targetDescription}
                onChange={(event) => setTargetDescription(event.target.value)}
                rows={6}
                maxLength={15_000}
                placeholder="粘贴目标岗位职责和要求，可让优化重点更贴近岗位。注意：只用于表达重点，不会把岗位要求写成你的经历。"
                className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
              <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">
                {targetDescription.trim().length.toLocaleString("zh-CN")} / 15,000 字符
              </span>
            </label>

            <button
              type="button"
              disabled={isOptimizing || !selectedResumeId}
              onClick={() => void handleOptimize()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isOptimizing ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                  />
                  DeepSeek 正在诊断表达…
                </>
              ) : (
                <>
                  <SparklesIcon className="h-4 w-4" />
                  {optimizationData ? "重新优化" : "开始 AI 简历优化"}
                </>
              )}
            </button>

            <div className="flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-[11px] leading-5 text-blue-900/75">
              <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <p>
                服务端会校验每条原文引用是否存在，并拒绝优化片段中出现简历原文没有的数字，避免编造量化成果。所有修改仍需本人确认事实真实后再使用。
              </p>
            </div>
          </div>
        </Panel>

        <div className="xl:col-span-8">
          {isLoadingLatest ? (
            <Panel className="p-5 sm:p-6">
              <div role="status" className="flex items-center gap-3 text-xs text-slate-500">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600"
                />
                正在读取该简历最近一次优化结果…
              </div>
            </Panel>
          ) : optimizationData ? (
            <div className="space-y-5">
              <Panel className="p-5 sm:p-6">
                <PanelHeader
                  title="优化诊断"
                  description={
                    optimizationCreatedAt
                      ? `结果已保存 · ${formatDate(optimizationCreatedAt)}`
                      : "AI 简历优化结果"
                  }
                  action={<StatusBadge tone="emerald">已通过结构与数字校验</StatusBadge>}
                />
                <p className="mt-4 break-words text-sm leading-7 text-slate-600">
                  {optimizationData.analysis.overallDiagnosis}
                </p>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
                  <StatusBadge tone="slate">
                    模型：{optimizationData.meta.model}
                  </StatusBadge>
                  <StatusBadge tone="slate">
                    本次共{" "}
                    {optimizationData.meta.usage.totalTokens.toLocaleString(
                      "zh-CN",
                    )}{" "}
                    Token
                  </StatusBadge>
                  <StatusBadge tone="blue">
                    {optimizationData.analysis.changes.length} 处表达优化
                  </StatusBadge>
                </div>
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-6 text-amber-900">
                  <p className="font-semibold">这些只是表达建议，尚未写入或替换你的原简历。</p>
                  <p className="mt-1 text-amber-900/80">
                    请确认每条建议符合真实经历后，再自行修改原文件。你可以复制单段建议、复制全部或下载为
                    Markdown 继续编辑。
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          buildOptimizationMarkdown(optimizationData),
                          "all",
                        )
                      }
                      className="inline-flex items-center rounded-xl border border-amber-300 bg-white px-3 py-2 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
                    >
                      {copiedKey === "all" ? "已复制全部建议" : "复制全部建议"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadAdvisory}
                      className="inline-flex items-center rounded-xl border border-amber-300 bg-white px-3 py-2 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
                    >
                      下载建议（Markdown）
                    </button>
                  </div>
                  {copyError ? (
                    <p role="alert" className="mt-2 text-[11px] font-medium text-rose-700">
                      {copyError}
                    </p>
                  ) : null}
                </div>
              </Panel>

              <div className="space-y-3">
                {optimizationData.analysis.changes.map((change, index) => (
                  <Panel key={`${index}-${change.title}`} className="p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy-950 text-[10px] font-semibold text-white">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h3 className="text-sm font-semibold text-navy-950">
                        {change.title}
                      </h3>
                      <StatusBadge tone={sectionTones[change.section]}>
                        {change.section}
                      </StatusBadge>
                    </div>
                    <p className="mt-3 text-xs leading-6 text-amber-800">
                      <span className="font-semibold">原表达问题：</span>
                      {change.issue}
                    </p>
                    <div className="mt-3 grid gap-3 lg:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <p className="text-[11px] font-medium text-slate-500">
                          修改前 · 原表达
                        </p>
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">
                          {change.original}
                        </p>
                      </div>
                      <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5">
                        <p className="text-[11px] font-medium text-blue-600">
                          修改后 · 建议表达
                        </p>
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-7 text-navy-950">
                          {change.revised}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 flex items-start gap-2 text-xs leading-6 text-slate-500">
                      <span
                        aria-hidden="true"
                        className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500"
                      />
                      {change.reason}
                    </p>
                    <div className="mt-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(change.revised, `change-${index}`)
                        }
                        className="inline-flex items-center rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                      >
                        {copiedKey === `change-${index}`
                          ? "已复制这段建议表达"
                          : "复制这段建议表达"}
                      </button>
                    </div>
                  </Panel>
                ))}
              </div>

              <Panel className="p-5 sm:p-6">
                <PanelHeader
                  title="需要本人确认的信息"
                  description="以下内容只是补充建议，AI 没有把它们写进优化后的表达，也不会凭空生成数字"
                  action={
                    <StatusBadge tone="amber">
                      {optimizationData.analysis.missingInfoToConfirm.length} 项
                    </StatusBadge>
                  }
                />
                {optimizationData.analysis.missingInfoToConfirm.length > 0 ? (
                  <ul className="mt-4 space-y-2.5">
                    {optimizationData.analysis.missingInfoToConfirm.map(
                      (item, index) => (
                        <li
                          key={`${index}-${item}`}
                          className="flex items-start gap-2.5 rounded-xl border border-amber-100 bg-amber-50/40 px-3.5 py-3 text-xs leading-6 text-slate-600"
                        >
                          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-100 text-[10px] font-semibold text-amber-800">
                            {index + 1}
                          </span>
                          {item}
                        </li>
                      ),
                    )}
                  </ul>
                ) : (
                  <p className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs text-slate-500">
                    AI 未提出额外的量化或事实确认项。仍请确认所有修改与原经历一致。
                  </p>
                )}
              </Panel>
            </div>
          ) : (
            <Panel className="flex min-h-[420px] flex-col items-center justify-center px-5 py-12 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                <SparklesIcon className="h-6 w-6" />
              </span>
              <p className="mt-4 text-base font-semibold text-navy-950">
                让表达更清晰，但事实仍然是你的
              </p>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                选择一份简历并点击开始，DeepSeek 会诊断空泛、重复或逻辑不清的表达，并给出工作经历与项目经历的修改前后对比。没有数字证据的成果不会被编造。
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <StatusBadge tone="blue">原表达逐字校验</StatusBadge>
                <StatusBadge tone="cyan">数字防编造校验</StatusBadge>
                <StatusBadge tone="slate">修改前后对比</StatusBadge>
              </div>
            </Panel>
          )}
        </div>
      </div>
      {optimizationData ? (
        <NextStepPanel
          title="表达建议看完了，继续把优势用起来"
          description="下一步可以用同一份简历匹配真实目标岗位，或把岗位描述带入模拟面试。优化建议不会自动改写原简历。"
          links={[
            {
              href: `/job-seekers/jobs?resumeId=${selectedResumeId}`,
              title: "用这份简历匹配目标岗位",
              description: "查看匹配证据、能力差距、待核实事项与提升建议。",
              actionLabel: "开始岗位匹配",
            },
            {
              href: `/job-seekers/interview?resumeId=${selectedResumeId}`,
              title: "练习一场模拟面试",
              description: "按目标岗位生成 5 道问题，逐题获得反馈和总结。",
              actionLabel: "开始模拟面试",
            },
          ]}
        />
      ) : null}
    </div>
  );
}
