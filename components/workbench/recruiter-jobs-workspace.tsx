"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  CheckIcon,
  ClockIcon,
  FileTextIcon,
  LightbulbIcon,
  SparklesIcon,
  TargetIcon,
} from "@/components/icons";
import { AlertTriangleIcon } from "@/components/workbench/resume-parser-icons";
import {
  Panel,
  PanelHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/workbench/ui";
import {
  JD_MAX_DESCRIPTION_CHARS,
  JD_MIN_DESCRIPTION_CHARS,
  type JdEvidenceItem,
  type JdIssueType,
  type JdSkill,
} from "@/lib/jd/types";
import type {
  RecruiterJdAnalysisRecord,
  RecruiterJobResponse,
  RecruiterJobStatus,
  RecruiterJobSummary,
} from "@/lib/recruiters/types";

type PendingAction = {
  id: string;
  type: "reanalyze" | "status" | "delete";
} | null;

type ActionError = {
  jobId: string;
  message: string;
} | null;

const issueMeta: Record<
  JdIssueType,
  { label: string; tone: BadgeTone }
> = {
  vague: { label: "模糊要求", tone: "amber" },
  unreasonable: { label: "不合理要求", tone: "amber" },
  potentially_unfair: { label: "潜在不公平", tone: "amber" },
  missing_information: { label: "信息缺失", tone: "slate" },
  other: { label: "其他建议", tone: "slate" },
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

function EvidenceLine({ quotes }: { quotes: string[] }) {
  if (quotes.length === 0) return null;
  return (
    <div className="mt-2 space-y-1 border-l-2 border-blue-200 pl-2.5">
      {quotes.map((quote, index) => (
        <p
          key={`${index}-${quote}`}
          className="break-words text-[11px] leading-5 text-slate-500"
        >
          “{quote}”
        </p>
      ))}
    </div>
  );
}

function RequirementList({
  items,
  emptyText,
}: {
  items: JdEvidenceItem[];
  emptyText: string;
}) {
  if (items.length === 0) {
    return (
      <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
        {emptyText}
      </div>
    );
  }

  return (
    <ul className="mt-3 space-y-2.5">
      {items.map((item, index) => (
        <li
          key={`${index}-${item.text}`}
          className="rounded-2xl border border-slate-100 bg-[#fbfdff] p-3.5"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100">
              <CheckIcon className="h-2.5 w-2.5" strokeWidth={2.5} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm leading-6 text-slate-700">
                {item.text}
              </p>
              <EvidenceLine quotes={item.evidence} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function SkillList({
  items,
  emptyText,
}: {
  items: JdSkill[];
  emptyText: string;
}) {
  if (items.length === 0) {
    return (
      <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
        {emptyText}
      </div>
    );
  }
  return (
    <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
      {items.map((item, index) => (
        <li
          key={`${index}-${item.skill}`}
          className="rounded-2xl border border-slate-100 bg-[#fbfdff] p-3.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
              {item.skill}
            </span>
            {item.levelHint ? (
              <span className="text-[11px] text-slate-500">
                {item.levelHint}
              </span>
            ) : null}
          </div>
          <EvidenceLine quotes={item.evidence} />
        </li>
      ))}
    </ul>
  );
}

function SectionHeading({
  title,
  count,
}: {
  title: string;
  count?: number;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h4 className="text-sm font-semibold text-navy-950">{title}</h4>
      {typeof count === "number" ? (
        <span className="text-[11px] text-slate-500">{count} 项</span>
      ) : null}
    </div>
  );
}

export function RecruiterJobsWorkspace({
  initialJobs,
  defaultCompany,
  totalCount,
}: {
  initialJobs: RecruiterJobSummary[];
  defaultCompany: string;
  totalCount?: number;
}) {
  const [jobs, setJobs] = useState<RecruiterJobSummary[]>(initialJobs);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(
    initialJobs[0]?.id ?? null,
  );
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState(defaultCompany);
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("全职");
  const [salaryRange, setSalaryRange] = useState("");
  const [openings, setOpenings] = useState("1");
  const [rawDescription, setRawDescription] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionError, setActionError] = useState<ActionError>(null);
  const [jdHistory, setJdHistory] = useState<RecruiterJdAnalysisRecord[]>([]);
  const [historyJobId, setHistoryJobId] = useState<string | null>(null);
  const [historyPreviewId, setHistoryPreviewId] = useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const selectedJob =
    jobs.find((job) => job.id === selectedJobId) ?? null;
  const historyPreviewRecord =
    selectedJob && historyJobId === selectedJob.id && historyPreviewId
      ? jdHistory.find((record) => record.id === historyPreviewId) ?? null
      : null;
  const selectedProfile =
    historyPreviewRecord?.data.analysis ??
    selectedJob?.structuredProfile ??
    null;
  const selectedProfileModel =
    historyPreviewRecord?.data.meta.model ?? selectedJob?.analysisModel ?? null;
  const viewingOlderProfile = Boolean(
    historyPreviewRecord &&
      jdHistory[0] &&
      historyPreviewRecord.id !== jdHistory[0].id,
  );
  const descriptionLength = rawDescription.trim().length;
  const isPending = pendingAction !== null;

  async function loadJdHistory(jobId: string) {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const response = await fetch(`/api/recruiters/jobs/${jobId}/analyses`, {
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: RecruiterJdAnalysisRecord[] }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        throw new Error(
          payload && !payload.ok
            ? payload.error?.message || "历史 JD 分析加载失败，请稍后重试。"
            : "历史 JD 分析加载失败，请稍后重试。",
        );
      }
      setJdHistory(payload.data);
      setHistoryJobId(jobId);
      setHistoryPreviewId(null);
    } catch (caught) {
      setJdHistory([]);
      setHistoryJobId(jobId);
      setHistoryPreviewId(null);
      setHistoryError(
        caught instanceof Error
          ? caught.message
          : "历史 JD 分析加载失败，请稍后重试。",
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }

  async function toggleJdHistory() {
    if (!selectedJob || isPending || isLoadingHistory) return;
    if (historyJobId === selectedJob.id) {
      setHistoryJobId(null);
      setJdHistory([]);
      setHistoryPreviewId(null);
      setHistoryError(null);
      return;
    }
    await loadJdHistory(selectedJob.id);
  }

  function selectJob(jobId: string) {
    setSelectedJobId(jobId);
    setActionError(null);
    setHistoryPreviewId(null);
    setHistoryError(null);
    if (jobId !== historyJobId) {
      setHistoryJobId(null);
      setJdHistory([]);
    }
    requestAnimationFrame(() => {
      document
        .getElementById("jd-profile-panel")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function updateJob(nextJob: RecruiterJobSummary) {
    setJobs((previous) =>
      previous.map((job) => (job.id === nextJob.id ? nextJob : job)),
    );
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isCreating) return;
    setCreateError(null);
    setMessage(null);

    const trimmedTitle = title.trim();
    const trimmedCompany = company.trim();
    const trimmedDescription = rawDescription.trim();
    if (!trimmedTitle || !trimmedCompany) {
      setCreateError("请填写岗位名称和公司/团队名称。");
      return;
    }
    if (trimmedDescription.length < JD_MIN_DESCRIPTION_CHARS) {
      setCreateError(
        `岗位描述至少需要 ${JD_MIN_DESCRIPTION_CHARS} 个字符，才能进行可靠分析。`,
      );
      return;
    }
    if (trimmedDescription.length > JD_MAX_DESCRIPTION_CHARS) {
      setCreateError(
        `岗位描述不能超过 ${JD_MAX_DESCRIPTION_CHARS} 个字符。`,
      );
      return;
    }
    const parsedOpenings = Number(openings);
    if (
      !Number.isInteger(parsedOpenings) ||
      parsedOpenings < 1 ||
      parsedOpenings > 100
    ) {
      setCreateError("招聘人数需要是 1 到 100 的整数。");
      return;
    }

    setIsCreating(true);
    try {
      const response = await fetch("/api/recruiters/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          company: trimmedCompany,
          department: department.trim() || undefined,
          location: location.trim() || undefined,
          employmentType: employmentType || undefined,
          salaryRange: salaryRange.trim() || undefined,
          openings: parsedOpenings,
          rawDescription: trimmedDescription,
        }),
      });
      let payload: RecruiterJobResponse | null = null;
      try {
        payload = (await response.json()) as RecruiterJobResponse;
      } catch {
        payload = null;
      }
      if (!payload) {
        setCreateError("服务返回了无法识别的内容，请稍后重试。");
        return;
      }
      if (!response.ok || !payload.ok) {
        setCreateError(
          !payload.ok
            ? payload.error.message
            : "岗位分析失败，请稍后重试。",
        );
        return;
      }

      setJobs((previous) => [payload.data, ...previous]);
      setSelectedJobId(payload.data.id);
      setHistoryJobId(null);
      setJdHistory([]);
      setHistoryPreviewId(null);
      setHistoryError(null);
      setTitle("");
      setDepartment("");
      setSalaryRange("");
      setRawDescription("");
      setMessage(
        `岗位「${payload.data.title}」已保存，DeepSeek JD 分析已完成。`,
      );
      requestAnimationFrame(() => {
        document
          .getElementById("jd-profile-panel")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch {
      setCreateError("无法连接服务器，请稍后重试。");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleStatus(job: RecruiterJobSummary) {
    if (isPending) return;
    const nextStatus: RecruiterJobStatus =
      job.status === "open" ? "closed" : "open";
    setPendingAction({ id: job.id, type: "status" });
    setActionError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/recruiters/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        data?: RecruiterJobSummary;
        error?: { message?: string };
      } | null;
      if (!response.ok || !payload?.ok || !payload.data) {
        throw new Error(
          payload?.error?.message || "岗位状态更新失败，请稍后重试。",
        );
      }
      updateJob(payload.data);
      setMessage(
        `岗位「${job.title}」已${nextStatus === "open" ? "重新开放" : "关闭"}。`,
      );
    } catch (caught) {
      setActionError({
        jobId: job.id,
        message:
          caught instanceof Error
            ? caught.message
            : "岗位状态更新失败，请稍后重试。",
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleReanalyze(job: RecruiterJobSummary) {
    if (isPending) return;
    setPendingAction({ id: job.id, type: "reanalyze" });
    setActionError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/recruiters/jobs/${job.id}/analyze`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        data?: RecruiterJobSummary;
        error?: { message?: string };
      } | null;
      if (!response.ok || !payload?.ok || !payload.data) {
        throw new Error(
          payload?.error?.message || "岗位重新分析失败，请稍后重试。",
        );
      }
      updateJob(payload.data);
      setSelectedJobId(job.id);
      setHistoryPreviewId(null);
      if (historyJobId === job.id) {
        void loadJdHistory(job.id);
      }
      setMessage(`岗位「${job.title}」的 JD 画像已由 DeepSeek 重新生成并保存。`);
    } catch (caught) {
      setActionError({
        jobId: job.id,
        message:
          caught instanceof Error
            ? caught.message
            : "岗位重新分析失败，请稍后重试。",
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleDelete(job: RecruiterJobSummary) {
    if (isPending) return;
    if (
      !window.confirm(
        `确定要删除岗位「${job.title}」吗？该岗位的 JD 分析和所有人岗匹配记录也会一并删除，且无法恢复。`,
      )
    ) {
      return;
    }
    setPendingAction({ id: job.id, type: "delete" });
    setActionError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/recruiters/jobs/${job.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
      } | null;
      if (!response.ok || !payload?.ok) {
        throw new Error(
          payload?.error?.message || "岗位删除失败，请稍后重试。",
        );
      }
      const remaining = jobs.filter((item) => item.id !== job.id);
      setJobs(remaining);
      setSelectedJobId((current) =>
        current === job.id ? remaining[0]?.id ?? null : current,
      );
      if (historyJobId === job.id) {
        setHistoryJobId(null);
        setJdHistory([]);
        setHistoryPreviewId(null);
        setHistoryError(null);
      }
      setMessage(`岗位「${job.title}」已删除。`);
    } catch (caught) {
      setActionError({
        jobId: job.id,
        message:
          caught instanceof Error
            ? caught.message
            : "岗位删除失败，请稍后重试。",
      });
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <div className="mt-6 space-y-5">
      {message ? (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-900"
        >
          {message}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel className="p-5 sm:p-6 xl:col-span-5">
          <PanelHeader
            title="新增岗位"
            description="粘贴真实岗位描述，DeepSeek 会提取岗位画像并检查模糊或不合理要求"
            action={<StatusBadge tone="blue">真实模型分析</StatusBadge>}
          />

          <form onSubmit={handleCreate} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">
                  岗位名称
                </span>
                <input
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={120}
                  placeholder="例如：高级数据分析师"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  公司 / 团队
                </span>
                <input
                  required
                  value={company}
                  onChange={(event) => setCompany(event.target.value)}
                  maxLength={120}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  招聘部门（选填）
                </span>
                <input
                  value={department}
                  onChange={(event) => setDepartment(event.target.value)}
                  maxLength={80}
                  placeholder="例如：数据智能部"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  工作城市（选填）
                </span>
                <input
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  maxLength={80}
                  placeholder="例如：上海"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  用工形式
                </span>
                <select
                  value={employmentType}
                  onChange={(event) => setEmploymentType(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                >
                  <option>全职</option>
                  <option>兼职</option>
                  <option>实习</option>
                  <option>合同制</option>
                  <option>远程</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  薪资范围（选填）
                </span>
                <input
                  value={salaryRange}
                  onChange={(event) => setSalaryRange(event.target.value)}
                  maxLength={80}
                  placeholder="例如：25-35K"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">
                  招聘人数
                </span>
                <input
                  required
                  type="number"
                  min={1}
                  max={100}
                  value={openings}
                  onChange={(event) => setOpenings(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:max-w-[10rem]"
                />
              </label>
            </div>

            <label className="block">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-700">
                  岗位描述 JD
                </span>
                <span
                  className={`text-[11px] ${
                    descriptionLength > JD_MAX_DESCRIPTION_CHARS
                      ? "text-rose-600"
                      : "text-slate-500"
                  }`}
                >
                  {descriptionLength.toLocaleString("zh-CN")} /{" "}
                  {JD_MAX_DESCRIPTION_CHARS.toLocaleString("zh-CN")}
                </span>
              </div>
              <textarea
                required
                rows={12}
                value={rawDescription}
                onChange={(event) => setRawDescription(event.target.value)}
                maxLength={JD_MAX_DESCRIPTION_CHARS + 500}
                placeholder={
                  "粘贴完整岗位描述，包括岗位职责、任职要求、必备技能、加分条件和学历/经验要求。\n\n至少输入 80 个字符。请勿粘贴真实候选人的个人联系方式。"
                }
                className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
              <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
                提交后会真实调用 DeepSeek。若模型分析失败或结构校验不通过，岗位不会保存。
              </p>
            </label>

            {createError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"
              >
                <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
            >
              {isCreating ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"
                  />
                  DeepSeek 正在分析 JD…
                </>
              ) : (
                <>
                  <SparklesIcon className="h-4 w-4" />
                  AI 分析 JD 并保存岗位
                </>
              )}
            </button>
            {isCreating ? (
              <p role="status" className="text-center text-[11px] text-slate-500">
                正在生成结构化岗位画像并检查要求，通常需要十余秒。
              </p>
            ) : null}
          </form>
        </Panel>

        <Panel
          id="jd-profile-panel"
          className="scroll-mt-[92px] p-5 sm:p-6 xl:col-span-7"
        >
          <PanelHeader
            title="结构化岗位画像"
            description={
              selectedJob
                ? `${selectedJob.company} · ${selectedJob.title}`
                : "创建岗位或从下方选择岗位查看 AI 分析"
            }
            action={
              selectedJob ? (
                <StatusBadge
                  tone={selectedJob.status === "open" ? "emerald" : "slate"}
                >
                  {selectedJob.status === "open" ? "招聘中" : "已关闭"}
                </StatusBadge>
              ) : null
            }
          />

          {selectedJob && selectedProfile ? (
            <div className="mt-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={viewingOlderProfile ? "amber" : "blue"}>
                  {viewingOlderProfile ? "历史 JD 版本" : "DeepSeek JD 分析"}
                </StatusBadge>
                {selectedProfileModel ? (
                  <StatusBadge tone="slate">
                    模型：{selectedProfileModel}
                  </StatusBadge>
                ) : null}
                <StatusBadge tone="cyan">
                  已匹配 {selectedJob.matchCount} 次
                </StatusBadge>
                {selectedJob.averageMatch !== null ? (
                  <StatusBadge tone="emerald">
                    平均匹配{" "}
                    {Math.round(selectedJob.averageMatch)} 分
                  </StatusBadge>
                ) : null}
                <button
                  type="button"
                  disabled={isPending || isLoadingHistory}
                  onClick={() => void toggleJdHistory()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <ClockIcon className="h-3.5 w-3.5" />
                  {isLoadingHistory
                    ? "读取历史中…"
                    : historyJobId === selectedJob.id
                      ? "收起历史版本"
                      : "查看历史 JD 分析"}
                </button>
              </div>

              {historyJobId === selectedJob.id ? (
                <div className="mt-4 rounded-2xl border border-slate-200 bg-[#fbfdff] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-navy-950">
                      历史 JD 分析记录
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {viewingOlderProfile ? (
                        <button
                          type="button"
                          onClick={() => setHistoryPreviewId(null)}
                          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          恢复最新版本
                        </button>
                      ) : null}
                      <StatusBadge tone="slate">
                        {jdHistory.length} 条
                      </StatusBadge>
                    </div>
                  </div>

                  {historyError ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900"
                    >
                      {historyError}
                    </p>
                  ) : null}

                  {jdHistory.length > 0 ? (
                    <div className="mt-2 grid gap-2 md:grid-cols-2">
                      {jdHistory.map((record, index) => {
                        const isLatest = index === 0;
                        const active =
                          historyPreviewId === record.id ||
                          (!historyPreviewId && isLatest);
                        return (
                          <div
                            key={record.id}
                            className={`rounded-xl border p-1.5 ${
                              active
                                ? "border-blue-300 bg-blue-50/60"
                                : "border-slate-100 bg-white"
                            }`}
                          >
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setHistoryPreviewId(record.id)}
                              aria-label={`查看 ${formatDate(record.createdAt)} 的 JD 分析版本`}
                              className="w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-wait disabled:opacity-60"
                            >
                              <span className="block text-[11px] font-semibold text-navy-950">
                                {isLatest ? "最新分析" : "历史分析"} ·{" "}
                                {formatDate(record.createdAt)}
                              </span>
                              <span className="mt-0.5 block text-[10px] leading-5 text-slate-500">
                                {record.data.meta.model} ·{" "}
                                {record.data.analysis.responsibilities.length} 项职责 ·{" "}
                                {
                                  record.data.analysis.issues.length
                                } 项要求提示
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : !historyError ? (
                    <p className="mt-3 text-[11px] leading-5 text-slate-500">
                      暂无可显示的历史分析记录。
                    </p>
                  ) : null}

                  <p className="mt-2 text-[11px] leading-5 text-slate-500">
                    选择记录可查看当时保存的 JD 画像；重新分析会生成新的最新版本，不会覆盖历史记录。
                  </p>
                </div>
              ) : null}

              <div className="mt-4 rounded-2xl border border-blue-100 bg-gradient-to-br from-[#f4f8ff] via-white to-white p-4 sm:p-5">
                <p className="text-sm leading-7 text-slate-600">
                  {selectedProfile.roleOverview.summary}
                </p>
                <div className="mt-4 grid gap-3 border-t border-blue-100/70 pt-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] text-slate-500">岗位级别</p>
                    <p className="mt-1 text-xs font-semibold text-navy-950">
                      {selectedProfile.roleOverview.seniority ?? "JD 未明确"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">经验要求</p>
                    <p className="mt-1 text-xs font-semibold text-navy-950">
                      {selectedProfile.roleOverview.experienceRequirement ??
                        "JD 未明确"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">学历要求</p>
                    <p className="mt-1 text-xs font-semibold text-navy-950">
                      {selectedProfile.roleOverview.educationRequirement ??
                        "JD 未明确"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">业务 / 技术领域</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {selectedProfile.roleOverview.domains.length > 0 ? (
                        selectedProfile.roleOverview.domains.map((domain) => (
                          <span
                            key={domain}
                            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-medium text-slate-600"
                          >
                            {domain}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-500">未明确</span>
                      )}
                    </div>
                  </div>
                </div>
                <EvidenceLine
                  quotes={selectedProfile.roleOverview.evidence}
                />
              </div>

              <details className="group mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-2">
                    <FileTextIcon className="h-4 w-4" />
                    查看原始岗位描述
                  </span>
                  <span className="text-[11px] font-normal text-slate-500">
                    {selectedJob.rawDescription.length} 字符
                  </span>
                </summary>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-t border-slate-100 bg-[#fbfdff] px-4 py-3 font-sans text-xs leading-6 text-slate-600">
                  {selectedJob.rawDescription}
                </pre>
              </details>

              <div className="mt-5 space-y-6">
                <section>
                  <SectionHeading
                    title="岗位职责"
                    count={selectedProfile.responsibilities.length}
                  />
                  <RequirementList
                    items={selectedProfile.responsibilities}
                    emptyText="JD 中未明确拆分出岗位职责，已在风险项中提示补充。"
                  />
                </section>

                <section className="border-t border-slate-100 pt-5">
                  <SectionHeading
                    title="任职要求（必备）"
                    count={selectedProfile.requiredQualifications.length}
                  />
                  <RequirementList
                    items={selectedProfile.requiredQualifications}
                    emptyText="未识别到明确的必备任职要求。"
                  />
                </section>

                <section className="border-t border-slate-100 pt-5">
                  <SectionHeading
                    title="加分条件"
                    count={selectedProfile.preferredQualifications.length}
                  />
                  <RequirementList
                    items={selectedProfile.preferredQualifications}
                    emptyText="未识别到明确的加分或优先条件。"
                  />
                </section>

                <div className="grid gap-5 border-t border-slate-100 pt-5 lg:grid-cols-2">
                  <section>
                    <SectionHeading
                      title="必备技能"
                      count={selectedProfile.requiredSkills.length}
                    />
                    <SkillList
                      items={selectedProfile.requiredSkills}
                      emptyText="未识别到明确的必备技能。"
                    />
                  </section>
                  <section>
                    <SectionHeading
                      title="加分技能"
                      count={selectedProfile.preferredSkills.length}
                    />
                    <SkillList
                      items={selectedProfile.preferredSkills}
                      emptyText="未识别到明确的加分技能。"
                    />
                  </section>
                </div>

                <section className="border-t border-slate-100 pt-5">
                  <SectionHeading title="检索关键词" />
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {selectedProfile.keywords.length > 0 ? (
                      selectedProfile.keywords.map((keyword) => (
                        <span
                          key={keyword}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                        >
                          {keyword}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">
                        AI 未提取到检索关键词。
                      </span>
                    )}
                  </div>
                </section>

                <section className="border-t border-slate-100 pt-5">
                  <SectionHeading
                    title="模糊或不合理要求"
                    count={selectedProfile.issues.length}
                  />
                  {selectedProfile.issues.length > 0 ? (
                    <div className="mt-3 space-y-2.5">
                      {selectedProfile.issues.map((issue, index) => {
                        const meta = issueMeta[issue.type];
                        return (
                          <article
                            key={`${index}-${issue.issue}`}
                            className="rounded-2xl border border-amber-100 bg-amber-50/40 p-3.5"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge tone={meta.tone}>
                                {meta.label}
                              </StatusBadge>
                            </div>
                            {issue.quote ? (
                              <p className="mt-2 rounded-xl bg-white/80 px-3 py-2 text-xs leading-5 text-slate-500">
                                “{issue.quote}”
                              </p>
                            ) : null}
                            <p className="mt-2 break-words text-xs font-medium leading-6 text-navy-950">
                              {issue.issue}
                            </p>
                            <p className="mt-2 flex items-start gap-1.5 break-words text-xs leading-6 text-slate-600">
                              <LightbulbIcon className="mt-1 h-3.5 w-3.5 shrink-0 text-amber-600" />
                              {issue.suggestion}
                            </p>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs text-slate-500">
                      AI 未识别到明显的模糊、不合理或潜在不公平要求。仍建议发布前人工复核。
                    </div>
                  )}
                </section>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <Link
                  href={`/recruiters/matching?jobId=${selectedJob.id}`}
                  className="inline-flex items-center gap-2 rounded-full bg-navy-950 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-navy-950/15 transition-colors hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  <TargetIcon className="h-3.5 w-3.5" />
                  用该岗位进行人岗匹配
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => void handleReanalyze(selectedJob)}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/60 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <SparklesIcon className="h-3.5 w-3.5" />
                  {pendingAction?.id === selectedJob.id &&
                  pendingAction.type === "reanalyze"
                    ? "正在重新分析…"
                    : "重新分析 JD"}
                </button>
              </div>
              {actionError?.jobId === selectedJob.id ? (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
                >
                  {actionError.message}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="mt-5 flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-5 py-10 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm ring-1 ring-blue-100">
                <BriefcaseIcon className="h-6 w-6" />
              </span>
              <p className="mt-4 text-base font-semibold text-navy-950">
                让 AI 读懂你的岗位需求
              </p>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                在左侧粘贴岗位描述，DeepSeek 会提取职责、任职要求、必备技能、加分条件和关键词，并指出模糊或潜在不公平要求。
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <StatusBadge tone="blue">岗位职责</StatusBadge>
                <StatusBadge tone="cyan">必备 / 加分技能</StatusBadge>
                <StatusBadge tone="amber">模糊要求检查</StatusBadge>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <section aria-labelledby="saved-jobs-heading" className="pt-1">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
              已保存岗位
            </p>
            <h2
              id="saved-jobs-heading"
              className="mt-2 text-xl font-semibold tracking-tight text-navy-950 sm:text-2xl"
            >
              岗位与 JD 分析
            </h2>
          </div>
          <StatusBadge tone="slate">共 {totalCount ?? jobs.length} 个</StatusBadge>
        </div>

        {jobs.length > 0 ? (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {jobs.map((job) => {
              const isSelected = job.id === selectedJobId;
              const jobPending =
                pendingAction?.id === job.id ? pendingAction.type : null;
              const meta = [
                job.department,
                job.location,
                job.employmentType,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <article
                  key={job.id}
                  id={`job-${job.id}`}
                  className={`rounded-3xl border bg-white p-5 shadow-[0_20px_60px_-48px_rgba(6,22,46,0.4)] transition-colors ${
                    isSelected
                      ? "border-blue-300 ring-2 ring-blue-100"
                      : "border-slate-200/80"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                        <BriefcaseIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="break-words text-base font-semibold text-navy-950">
                          {job.title}
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          {job.company}
                          {meta ? ` · ${meta}` : ""}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      tone={job.status === "open" ? "emerald" : "slate"}
                    >
                      {job.status === "open" ? "招聘中" : "已关闭"}
                    </StatusBadge>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[#f8fbff] p-3 ring-1 ring-blue-50">
                    <div>
                      <p className="text-[10px] text-slate-500">招聘人数</p>
                      <p className="mt-1 text-sm font-semibold text-navy-950">
                        {job.openings} 人
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">匹配次数</p>
                      <p className="mt-1 text-sm font-semibold text-navy-950">
                        {job.matchCount} 次
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">平均匹配</p>
                      <p className="mt-1 text-sm font-semibold text-blue-700">
                        {job.averageMatch === null
                          ? "暂无"
                          : `${Math.round(job.averageMatch)} 分`}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span>创建于 {formatDate(job.createdAt)}</span>
                    {job.salaryRange ? <span>{job.salaryRange}</span> : null}
                    {job.analysisModel ? (
                      <span>JD 模型：{job.analysisModel}</span>
                    ) : null}
                  </div>

                  {actionError?.jobId === job.id ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900"
                    >
                      {actionError.message}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => selectJob(job.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-2 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <FileTextIcon className="h-3.5 w-3.5" />
                      {isSelected ? "正在查看画像" : "查看 JD 画像"}
                    </button>
                    <Link
                      href={`/recruiters/jobs/${job.id}/edit`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      编辑岗位
                    </Link>
                    <Link
                      href={`/recruiters/matching?jobId=${job.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <TargetIcon className="h-3.5 w-3.5" />
                      人岗匹配
                    </Link>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => void handleReanalyze(job)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <SparklesIcon className="h-3.5 w-3.5" />
                      {jobPending === "reanalyze" ? "分析中…" : "重新分析"}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => void handleStatus(job)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      {jobPending === "status"
                        ? "更新中…"
                        : job.status === "open"
                          ? "关闭岗位"
                          : "重新开放"}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => void handleDelete(job)}
                      className="ml-auto inline-flex items-center rounded-xl px-2.5 py-2 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {jobPending === "delete" ? "删除中…" : "删除"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Panel className="mt-4 flex flex-col items-center justify-center px-5 py-12 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
              <BriefcaseIcon className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-navy-950">
              还没有保存的岗位
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-5 text-slate-500">
              在上方输入真实岗位描述，DeepSeek 会生成结构化画像并保存为可匹配岗位。
            </p>
          </Panel>
        )}
      </section>
    </div>
  );
}
