"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRightIcon,
  CheckIcon,
  FileTextIcon,
  LightbulbIcon,
  MessageSquareIcon,
  MicIcon,
  SparklesIcon,
  TargetIcon,
} from "@/components/icons";
import {
  AlertTriangleIcon,
  ShieldCheckIcon,
} from "@/components/workbench/resume-parser-icons";
import {
  Panel,
  PanelHeader,
  ProgressBar,
  ProgressRing,
  StatusBadge,
  type BadgeTone,
  type ProgressTone,
} from "@/components/workbench/ui";
import { LoadMoreButton } from "@/components/workbench/load-more-button";
import {
  INTERVIEW_HANDOFF_STORAGE_KEY,
  parseInterviewHandoff,
} from "@/lib/seeker/handoff";
import {
  INTERVIEW_ANSWER_DIMENSIONS,
  INTERVIEW_SUMMARY_DIMENSIONS,
  type InterviewAnswerDimensionKey,
  type InterviewAnswerFeedback,
  type InterviewAnswerRecord,
  type InterviewSessionRecord,
  type InterviewSummaryDimensionKey,
} from "@/lib/seeker-ai/types";
import type { SeekerResumeSummary } from "@/lib/seeker/types";

const answerTones: Record<InterviewAnswerDimensionKey, ProgressTone> = {
  relevance: "blue",
  logic: "cyan",
  specificity: "emerald",
  jobFit: "navy",
};

const summaryTones: Record<InterviewSummaryDimensionKey, ProgressTone> = {
  expression: "blue",
  structure: "cyan",
  professionalDepth: "navy",
  jobFit: "emerald",
  evidence: "amber",
};

const statusMeta: Record<
  InterviewSessionRecord["status"],
  { label: string; tone: BadgeTone }
> = {
  active: { label: "进行中", tone: "blue" },
  completed: { label: "已完成", tone: "emerald" },
  abandoned: { label: "已结束", tone: "slate" },
};

const practiceTips = [
  "用“结论 — 背景 — 行动 — 结果”组织案例，回答控制在 90 秒左右。",
  "只讲真实经历，用具体职责、行动和结果替代“认真负责”等空泛形容。",
  "如果简历缺少量化数据，不要编造。说明你的实际贡献与可验证的结果。",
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

function AnswerFeedbackView({
  answerRecord,
}: {
  answerRecord: InterviewAnswerRecord;
}) {
  const { feedback } = answerRecord;
  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-4 rounded-2xl border border-blue-100/80 bg-gradient-to-br from-[#f4f8ff] via-white to-white p-4 sm:grid-cols-[auto_1fr] sm:p-5">
        <div className="flex items-center gap-4">
          <ProgressRing value={feedback.overallScore} size="lg" tone="blue" />
          <div>
            <p className="text-xs text-slate-500">本题回答得分</p>
            <p className="mt-1 text-2xl font-semibold leading-none text-navy-950">
              {feedback.overallScore}
              <span className="text-xs font-medium text-slate-500"> / 100</span>
            </p>
            <p className="mt-1.5 text-[11px] text-slate-500">
              四维平均分，规则见提问说明
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {INTERVIEW_ANSWER_DIMENSIONS.map((dimension) => {
            const score = feedback.dimensionScores[dimension.key];
            return (
              <div key={dimension.key}>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-slate-600">
                    {dimension.label}
                  </span>
                  <span className="font-semibold text-navy-950">
                    {score}
                  </span>
                </div>
                <ProgressBar
                  value={score}
                  tone={answerTones[dimension.key]}
                  label={`${dimension.label} ${score}`}
                  className="mt-2"
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/30 p-4">
          <p className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
            <CheckIcon className="h-4 w-4" />
            本题亮点
          </p>
          <ul className="mt-2.5 space-y-2 text-xs leading-6 text-slate-600">
            {feedback.strengths.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-amber-50/30 p-4">
          <p className="flex items-center gap-2 text-xs font-semibold text-amber-800">
            <LightbulbIcon className="h-4 w-4" />
            改进建议
          </p>
          <ul className="mt-2.5 space-y-2 text-xs leading-6 text-slate-600">
            {feedback.improvements.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
        <p className="text-xs font-semibold text-navy-950">
          表达优化参考
          <span className="ml-2 text-[11px] font-normal text-slate-500">
            不新增你未说过的事实或数字
          </span>
        </p>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">
          {feedback.polishedAnswer}
        </p>
      </div>

      <details className="group rounded-2xl border border-slate-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
          查看我的原始回答
          <span className="text-[11px] font-normal text-slate-500">
            {answerRecord.answer.length} 字符
          </span>
        </summary>
        <p className="whitespace-pre-wrap break-words border-t border-slate-100 bg-[#fbfdff] px-4 py-3 text-xs leading-6 text-slate-600">
          {answerRecord.answer}
        </p>
      </details>
    </div>
  );
}

function SummaryPanel({
  session,
  onNew,
}: {
  session: InterviewSessionRecord;
  onNew: () => void;
}) {
  const summary = session.summary;
  if (!summary) return null;
  return (
    <div id="interview-summary-panel" className="space-y-5">
      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="模拟面试总结"
          description={`${session.targetRole} · 5 道题已完成`}
          action={<StatusBadge tone="emerald">已完成</StatusBadge>}
        />

        <div className="mt-5 grid gap-5 rounded-2xl border border-blue-100/80 bg-gradient-to-br from-[#f4f8ff] via-white to-white p-4 sm:grid-cols-[auto_1fr] sm:p-5">
          <div className="flex items-center gap-4">
            <ProgressRing
              value={summary.overallScore}
              size="lg"
              tone="blue"
            />
            <div>
              <p className="text-xs text-slate-500">综合表现</p>
              <p className="mt-1 text-3xl font-semibold leading-none text-navy-950">
                {summary.overallScore}
                <span className="text-sm font-medium text-slate-500">
                  {" "}
                  / 100
                </span>
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500">
                五个维度平均分
              </p>
            </div>
          </div>
          <div className="min-w-0 sm:border-l sm:border-blue-100 sm:pl-5">
            <p className="text-xs font-semibold text-navy-950">整体表现</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">
              {summary.summary}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {INTERVIEW_SUMMARY_DIMENSIONS.map((dimension) => {
            const score = summary.dimensionScores[dimension.key];
            return (
              <div key={dimension.key}>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-slate-600">
                    {dimension.label}
                  </span>
                  <span className="font-semibold text-navy-950">{score} 分</span>
                </div>
                <ProgressBar
                  value={score}
                  tone={summaryTones[dimension.key]}
                  label={`${dimension.label} ${score} 分`}
                  className="mt-2"
                />
              </div>
            );
          })}
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel className="p-5 sm:p-6">
          <PanelHeader
            title="做得较好的地方"
            description="本次回答中值得继续保持的表现"
          />
          <ul className="mt-4 space-y-2.5">
            {summary.strengths.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/30 px-3.5 py-3 text-xs leading-6 text-slate-600"
              >
                <CheckIcon className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                {item}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel className="p-5 sm:p-6">
          <PanelHeader
            title="优先提升方向"
            description="下一次练习最值得改进的地方"
          />
          <ul className="mt-4 space-y-2.5">
            {summary.improvements.map((item, index) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-xl border border-amber-100 bg-amber-50/30 px-3.5 py-3 text-xs leading-6 text-slate-600"
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-100 text-[10px] font-semibold text-amber-800">
                  {index + 1}
                </span>
                {item}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="下一次练习计划"
          description="可以把这些动作直接用于下一次模拟或真实面试准备"
          action={<StatusBadge tone="blue">可执行</StatusBadge>}
        />
        <ol className="mt-4 grid gap-2.5 md:grid-cols-2">
          {summary.practicePlan.map((item, index) => (
            <li
              key={item}
              className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-[#fbfdff] px-3.5 py-3 text-xs leading-6 text-slate-600"
            >
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-blue-50 text-[10px] font-semibold text-blue-700">
                {index + 1}
              </span>
              {item}
            </li>
          ))}
        </ol>
      </Panel>

      <div className="flex flex-col gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-5 text-blue-900/75">
          总结由 DeepSeek 基于本次回答生成，仅供练习参考，不构成录用或淘汰结论。
          {session.model ? ` 模型：${session.model}。` : ""}
        </p>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          <MicIcon className="h-4 w-4" />
          开始新的模拟面试
        </button>
      </div>
    </div>
  );
}

export function SeekerInterviewWorkspace({
  resumes,
  initialActive,
  initialHistory,
  defaultResumeId,
  defaultTargetRole,
  startNew = false,
}: {
  resumes: SeekerResumeSummary[];
  initialActive: InterviewSessionRecord | null;
  initialHistory: InterviewSessionRecord[];
  defaultResumeId?: string | null;
  defaultTargetRole?: string | null;
  startNew?: boolean;
}) {
  const initialSession = startNew
    ? null
    : initialActive ?? initialHistory[0] ?? null;
  const [history, setHistory] =
    useState<InterviewSessionRecord[]>(initialHistory);
  const [session, setSession] = useState<InterviewSessionRecord | null>(
    initialSession,
  );
  const [resumeId, setResumeId] = useState(
    resumes.some((item) => item.id === defaultResumeId)
      ? defaultResumeId!
      : initialActive?.resumeId &&
          resumes.some((item) => item.id === initialActive.resumeId)
        ? initialActive.resumeId
        : resumes[0]?.id ?? "",
  );
  const [targetRole, setTargetRole] = useState(defaultTargetRole ?? "");
  const [jobDescription, setJobDescription] = useState("");
  const [answer, setAnswer] = useState("");
  const [pendingFeedbackIndex, setPendingFeedbackIndex] = useState<
    number | null
  >(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isAnswering, setIsAnswering] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isAbandoning, setIsAbandoning] = useState(false);
  const [deletingHistoryId, setDeletingHistoryId] = useState<string | null>(
    null,
  );
  const [isLoadingMoreHistory, setIsLoadingMoreHistory] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(
    initialHistory.length >= 6,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!startNew) return;
    try {
      const handoff = parseInterviewHandoff(
        window.sessionStorage.getItem(INTERVIEW_HANDOFF_STORAGE_KEY),
      );
      if (
        handoff &&
        handoff.resumeId === resumeId &&
        handoff.targetRole === targetRole
      ) {
        setJobDescription(handoff.jobDescription);
      }
      if (handoff) {
        window.sessionStorage.removeItem(INTERVIEW_HANDOFF_STORAGE_KEY);
      }
    } catch {
      // 本地存储不可用时，仍保留 URL 中的目标岗位名称。
    }
  }, [resumeId, startNew, targetRole]);

  const busy = isStarting || isAnswering || isSummarizing || isAbandoning;
  const isActive = session?.status === "active";
  const answeredCount = session?.answers.length ?? 0;
  const totalQuestions = session?.questions.length ?? 5;
  const allAnswered = Boolean(
    session && answeredCount >= totalQuestions && totalQuestions > 0,
  );
  const currentQuestion =
    session && isActive && !allAnswered
      ? session.questions[answeredCount]
      : null;
  const pendingAnswer =
    session && pendingFeedbackIndex !== null
      ? session.answers[pendingFeedbackIndex] ?? null
      : null;
  const completionPercent =
    totalQuestions > 0
      ? Math.round((answeredCount / totalQuestions) * 100)
      : 0;

  function mergeHistory(record: InterviewSessionRecord) {
    setHistory((previous) =>
      [
        record,
        ...previous.filter((item) => item.id !== record.id),
      ],
    );
  }

  async function handleLoadMoreHistory() {
    if (isLoadingMoreHistory) return;
    setIsLoadingMoreHistory(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/job-seekers/interviews?limit=6&offset=${history.length}`,
      );
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: InterviewSessionRecord[] }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "更多面试记录加载失败，请稍后重试。"
            : "更多面试记录加载失败，请稍后重试。",
        );
        return;
      }
      const incoming = payload.data;
      setHistory((previous) => [
        ...previous,
        ...incoming.filter(
          (item) => !previous.some((existing) => existing.id === item.id),
        ),
      ]);
      setHasMoreHistory(incoming.length === 6);
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setIsLoadingMoreHistory(false);
    }
  }

  function scrollToSession() {
    requestAnimationFrame(() => {
      document
        .getElementById("interview-session-panel")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function handleStart(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isStarting) return;
    setError(null);
    const role = targetRole.trim();
    const description = jobDescription.trim();
    if (!role || role.length > 120) {
      setError("请输入 1 到 120 个字符的目标岗位名称。");
      return;
    }
    if (description.length > 15_000) {
      setError("岗位描述不能超过 15,000 个字符。");
      return;
    }
    setIsStarting(true);
    try {
      const response = await fetch("/api/job-seekers/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetRole: role,
          jobDescription: description || undefined,
          resumeId: resumeId || undefined,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: InterviewSessionRecord }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "模拟面试生成失败，请稍后重试。"
            : "模拟面试生成失败，请稍后重试。",
        );
        return;
      }
      setSession(payload.data);
      mergeHistory(payload.data);
      setPendingFeedbackIndex(null);
      setAnswer("");
      scrollToSession();
    } catch {
      setError("无法连接本地模拟面试服务，请稍后重试。");
    } finally {
      setIsStarting(false);
    }
  }

  async function handleSubmitAnswer() {
    if (!session || !currentQuestion || isAnswering) return;
    setError(null);
    const cleaned = answer.trim();
    if (cleaned.length < 5) {
      setError("请至少输入 5 个字符的回答，再提交分析。");
      return;
    }
    if (cleaned.length > 5_000) {
      setError("本次回答不能超过 5,000 个字符。");
      return;
    }
    const index = answeredCount;
    setIsAnswering(true);
    try {
      const response = await fetch(
        `/api/job-seekers/interviews/${session.id}/answers`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer: cleaned }),
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | {
            ok: true;
            data: { session: InterviewSessionRecord; answer: InterviewAnswerRecord };
          }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "回答分析失败，请稍后重试。"
            : "回答分析失败，请稍后重试。",
        );
        return;
      }
      setSession(payload.data.session);
      mergeHistory(payload.data.session);
      setPendingFeedbackIndex(index);
      setAnswer("");
      scrollToSession();
    } catch {
      setError("无法连接模拟面试服务，请稍后重试。");
    } finally {
      setIsAnswering(false);
    }
  }

  async function handleSummary() {
    if (!session || isSummarizing) return;
    setError(null);
    setIsSummarizing(true);
    try {
      const response = await fetch(
        `/api/job-seekers/interviews/${session.id}/summary`,
        { method: "POST" },
      );
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: InterviewSessionRecord }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "面试总结生成失败，请稍后重试。"
            : "面试总结生成失败，请稍后重试。",
        );
        return;
      }
      setSession(payload.data);
      mergeHistory(payload.data);
      setPendingFeedbackIndex(null);
      scrollToSession();
    } catch {
      setError("无法连接模拟面试服务，请稍后重试。");
    } finally {
      setIsSummarizing(false);
    }
  }

  function handleNextQuestion() {
    setPendingFeedbackIndex(null);
    setAnswer("");
    setError(null);
    scrollToSession();
  }

  function handleNewSession() {
    if (busy) return;
    if (session) {
      setTargetRole(session.targetRole);
      setJobDescription(session.jobDescription ?? "");
      if (
        session.resumeId &&
        resumes.some((item) => item.id === session.resumeId)
      ) {
        setResumeId(session.resumeId);
      }
    }
    setSession(null);
    setPendingFeedbackIndex(null);
    setAnswer("");
    setError(null);
  }

  function showHistoryRecord(record: InterviewSessionRecord) {
    if (busy || deletingHistoryId) return;
    setSession(record);
    setPendingFeedbackIndex(null);
    setAnswer("");
    setError(null);
    setTargetRole(record.targetRole);
    setJobDescription(record.jobDescription ?? "");
    if (
      record.resumeId &&
      resumes.some((item) => item.id === record.resumeId)
    ) {
      setResumeId(record.resumeId);
    }
    scrollToSession();
  }

  async function handleDeleteHistory(record: InterviewSessionRecord) {
    if (busy || deletingHistoryId) return;
    if (
      !window.confirm(
        `确定删除「${record.targetRole}」这次模拟面试记录吗？题目、逐题回答与总结将一并删除，且无法恢复。`,
      )
    ) {
      return;
    }
    setDeletingHistoryId(record.id);
    setError(null);
    try {
      const response = await fetch(`/api/job-seekers/interviews/${record.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "模拟面试记录删除失败，请稍后重试。"
            : "模拟面试记录删除失败，请稍后重试。",
        );
        return;
      }
      setHistory((previous) =>
        previous.filter((item) => item.id !== record.id),
      );
      if (session?.id === record.id) {
        setSession(null);
        setPendingFeedbackIndex(null);
        setAnswer("");
        setTargetRole(record.targetRole);
        setJobDescription(record.jobDescription ?? "");
        if (
          record.resumeId &&
          resumes.some((item) => item.id === record.resumeId)
        ) {
          setResumeId(record.resumeId);
        }
      }
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setDeletingHistoryId(null);
    }
  }

  async function handleAbandonSession() {
    if (!session || session.status !== "active" || isAbandoning) return;
    if (
      !window.confirm(
        "确定结束当前模拟面试吗？已提交的题目和回答会保留，但本场将不能继续作答或生成总结。",
      )
    ) {
      return;
    }
    setIsAbandoning(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/job-seekers/interviews/${session.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "abandon" }),
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: InterviewSessionRecord }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok || !payload.data) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "结束模拟面试失败，请稍后重试。"
            : "结束模拟面试失败，请稍后重试。",
        );
        return;
      }
      setSession(payload.data);
      mergeHistory(payload.data);
      setPendingFeedbackIndex(null);
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setIsAbandoning(false);
    }
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-12">
      <div className="xl:col-span-8">
        {error ? (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"
          >
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {!session ? (
          <Panel className="p-5 sm:p-6">
            <PanelHeader
              title="开始一场针对目标岗位的模拟面试"
              description="AI 会生成 5 个问题，逐题回答后分析质量，全部完成后生成综合总结"
              action={<StatusBadge tone="blue">逐题反馈</StatusBadge>}
            />
            <form onSubmit={handleStart} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="block">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="interview-resume-select"
                      className="text-xs font-semibold text-slate-700"
                    >
                      参考简历（选填）
                    </label>
                    <Link
                      href="/job-seekers/resume"
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-800"
                    >
                      管理简历
                    </Link>
                  </div>
                  <select
                    id="interview-resume-select"
                    value={resumeId}
                    disabled={isStarting}
                    onChange={(event) => setResumeId(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
                  >
                    <option value="">不使用简历，仅按目标岗位出题</option>
                    {resumes.map((resume) => (
                      <option key={resume.id} value={resume.id}>
                        {resume.name} · {resume.fileName}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
                    提供简历后，AI 会针对真实项目与经历追问，并标记对应原文依据。
                  </p>
                </div>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    目标岗位
                  </span>
                  <input
                    required
                    value={targetRole}
                    disabled={isStarting}
                    onChange={(event) => setTargetRole(event.target.value)}
                    maxLength={120}
                    placeholder="例如：高级数据分析师"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
                    只填岗位名称即可出题；填写岗位描述会让问题更贴近真实要求。
                  </p>
                </label>
              </div>
              <label className="block">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">
                    目标岗位描述（选填）
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {jobDescription.trim().length.toLocaleString("zh-CN")} / 15,000
                  </span>
                </div>
                <textarea
                  value={jobDescription}
                  disabled={isStarting}
                  onChange={(event) => setJobDescription(event.target.value)}
                  rows={8}
                  maxLength={15_500}
                  placeholder="粘贴岗位职责与任职要求，可让问题更贴近该岗位。"
                  className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </label>
              <div className="flex flex-col gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2.5 text-[11px] leading-5 text-blue-900/75">
                  <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  题目、回答评价和总结均由 DeepSeek 生成并保存到当前求职者账号；不询问性别、年龄、婚育等敏感信息。
                </p>
                <button
                  type="submit"
                  disabled={isStarting}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
                >
                  {isStarting ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                      />
                      DeepSeek 正在出题…
                    </>
                  ) : (
                    <>
                      <SparklesIcon className="h-4 w-4" />
                      生成 5 个面试问题
                    </>
                  )}
                </button>
              </div>
            </form>
          </Panel>
        ) : (
          <div id="interview-session-panel" className="scroll-mt-[92px] space-y-5">
            <Panel className="p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
                    模拟面试
                  </p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight text-navy-950 sm:text-2xl">
                    {session.targetRole}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-500">
                    开始于 {formatDate(session.createdAt)} · 模型 {session.model ?? "deepseek-flash"} · 累计{" "}
                    {session.usage.totalTokens.toLocaleString("zh-CN")} Token
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <StatusBadge tone={statusMeta[session.status].tone}>
                    {session.status === "active" && allAnswered
                      ? "待生成总结"
                      : statusMeta[session.status].label}
                  </StatusBadge>
                  {session.status === "active" ? (
                    <button
                      type="button"
                      onClick={() => void handleAbandonSession()}
                      disabled={isAbandoning}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      {isAbandoning ? "结束中…" : "结束本场面试"}
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-slate-500">
                    已完成 {answeredCount} / {totalQuestions} 题
                  </span>
                  <span className="font-semibold text-navy-950">
                    {completionPercent}%
                  </span>
                </div>
                <ProgressBar
                  value={completionPercent}
                  tone={session.status === "completed" ? "emerald" : "blue"}
                  label={`模拟面试进度 ${completionPercent}%`}
                  className="mt-2"
                />
              </div>
            </Panel>

            {session.status === "completed" && session.summary ? (
              <SummaryPanel session={session} onNew={handleNewSession} />
            ) : pendingAnswer && pendingFeedbackIndex !== null ? (
              <Panel className="p-5 sm:p-6">
                <PanelHeader
                  title={`第 ${pendingAnswer.questionIndex + 1} 题 · 回答分析`}
                  description={pendingAnswer.question}
                  action={<StatusBadge tone="blue">AI 反馈</StatusBadge>}
                />
                <AnswerFeedbackView answerRecord={pendingAnswer} />
                <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[11px] leading-5 text-slate-500">
                    本次反馈由 {pendingAnswer.model} 生成，仅用于练习改进。
                  </p>
                  {allAnswered ? (
                    <button
                      type="button"
                      disabled={isSummarizing}
                      onClick={() => void handleSummary()}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                    >
                      {isSummarizing ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                          />
                          DeepSeek 正在生成总结…
                        </>
                      ) : (
                        <>
                          <SparklesIcon className="h-4 w-4" />
                          生成面试总结
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                    >
                      进入下一题
                      <ArrowRightIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {error ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
                  >
                    {error}
                  </p>
                ) : null}
              </Panel>
            ) : currentQuestion ? (
              <Panel className="p-5 sm:p-6">
                <PanelHeader
                  title={`第 ${answeredCount + 1} 题 / 共 ${totalQuestions} 题`}
                  description="请结合你的真实经历作答，AI 会根据当前回答本身进行评价"
                  action={<StatusBadge tone="blue">逐题练习</StatusBadge>}
                />
                <div className="mt-4 rounded-2xl border border-blue-100 bg-gradient-to-br from-[#f4f8ff] via-white to-white p-4 sm:p-5">
                  <h3 className="text-base font-semibold leading-7 text-navy-950 sm:text-lg">
                    {currentQuestion.question}
                  </h3>
                  <div className="mt-3 grid gap-2 text-xs leading-6 text-slate-600 sm:grid-cols-2">
                    <p>
                      <span className="font-semibold text-navy-950">
                        考察点：
                      </span>
                      {currentQuestion.focus}
                    </p>
                    <p>
                      <span className="font-semibold text-navy-950">
                        提问依据：
                      </span>
                      {currentQuestion.rationale}
                    </p>
                  </div>
                  {currentQuestion.resumeEvidence.length > 0 ? (
                    <div className="mt-3 rounded-xl border border-blue-100 bg-white/80 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-600">
                        对应简历原文
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {currentQuestion.resumeEvidence.map((quote) => (
                          <li
                            key={quote}
                            className="text-[11px] leading-5 text-slate-500"
                          >
                            “{quote}”
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                <label className="mt-4 block">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-700">
                      你的回答
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {answer.trim().length.toLocaleString("zh-CN")} / 5,000
                    </span>
                  </div>
                  <textarea
                    value={answer}
                    disabled={isAnswering}
                    onChange={(event) => setAnswer(event.target.value)}
                    rows={9}
                    maxLength={5_500}
                    placeholder="建议按“结论 — 背景 — 你的具体行动 — 结果”组织回答。只写真实经历，不确定的数据请直接说明或暂不写。"
                    className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
                    当前为文字回答与 AI 反馈，不进行语音录制；AI 不会替你把没说过的事实写进回答。
                  </p>
                </label>

                <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5 text-[11px] leading-5 text-slate-500">
                    <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <p>
                      提交后会真实调用 DeepSeek 分析相关性、逻辑、具体性与岗位契合度，并给出不新增事实的表达参考。
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isAnswering}
                    onClick={() => void handleSubmitAnswer()}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  >
                    {isAnswering ? (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                        />
                        DeepSeek 正在分析回答…
                      </>
                    ) : (
                      <>
                        <MessageSquareIcon className="h-4 w-4" />
                        提交回答并分析
                      </>
                    )}
                  </button>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {session.questions.map((_, index) => (
                    <span
                      key={index}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ring-1 ${
                        index < answeredCount
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
                          : index === answeredCount
                            ? "bg-blue-50 text-blue-700 ring-blue-100"
                            : "bg-slate-50 text-slate-500 ring-slate-200"
                      }`}
                    >
                      第 {index + 1} 题
                    </span>
                  ))}
                </div>
              </Panel>
            ) : allAnswered && !session.summary ? (
              <Panel className="p-5 sm:p-6">
                <PanelHeader
                  title="5 道题已全部作答"
                  description="可以生成综合面试总结，查看整体表现与下一步练习计划"
                  action={<StatusBadge tone="blue">等待总结</StatusBadge>}
                />
                <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-6 text-slate-600">
                    总结会综合 5 道题的维度评分和实际回答，由 DeepSeek 生成，不包含录用或淘汰结论。
                  </p>
                  <button
                    type="button"
                    disabled={isSummarizing}
                    onClick={() => void handleSummary()}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white transition-all hover:bg-blue-900 disabled:cursor-wait disabled:opacity-70"
                  >
                    {isSummarizing ? "正在生成总结…" : "生成面试总结"}
                  </button>
                </div>
              </Panel>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-5 xl:col-span-4">
        <Panel className="p-5 sm:p-6">
          <PanelHeader
            title="面试准备提示"
            description="基于真实经历，练习更清晰的表达"
          />
          <ul className="mt-4 space-y-3">
            {practiceTips.map((tip, index) => (
              <li
                key={tip}
                className="flex items-start gap-3 text-xs leading-6 text-slate-600"
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-blue-50 text-[10px] font-semibold text-blue-700 ring-1 ring-blue-100">
                  {index + 1}
                </span>
                {tip}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <PanelHeader
            title="面试记录"
            description="最近保存的模拟面试，点击查看题目、反馈与总结，或删除单条记录"
            action={<StatusBadge tone="slate">{history.length} 次</StatusBadge>}
          />
          {history.length > 0 ? (
            <>
            <div className="mt-4 space-y-2.5">
              {history.map((record) => {
                const active = record.id === session?.id;
                return (
                  <div
                    key={record.id}
                    className={`flex items-center gap-1 rounded-2xl border transition-colors ${
                      active
                        ? "border-blue-300 bg-blue-50/60"
                        : "border-slate-100 bg-[#fbfdff] hover:border-blue-200"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={busy || deletingHistoryId !== null}
                      onClick={() => showHistoryRecord(record)}
                      className="flex min-w-0 flex-1 items-center gap-3 p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-wait disabled:opacity-60"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-blue-700 ring-1 ring-slate-200">
                        <MicIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-navy-950">
                          {record.targetRole}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-500">
                          <span>{formatDate(record.updatedAt)}</span>
                          <span
                            aria-hidden="true"
                            className="h-1 w-1 rounded-full bg-slate-300"
                          />
                          <span>{record.questions.length} 道题</span>
                          <span
                            aria-hidden="true"
                            className="h-1 w-1 rounded-full bg-slate-300"
                          />
                          <span>{record.answers.length} 题已答</span>
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {record.overallScore !== null ? (
                          <p className="text-base font-bold leading-none text-blue-700">
                            {record.overallScore}
                            <span className="text-[10px] font-medium text-slate-500">
                              {" "}
                              分
                            </span>
                          </p>
                        ) : (
                          <StatusBadge tone={statusMeta[record.status].tone}>
                            {record.status === "active" &&
                            record.answers.length === record.questions.length
                              ? "待总结"
                              : statusMeta[record.status].label}
                          </StatusBadge>
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={busy || deletingHistoryId !== null}
                      onClick={() => void handleDeleteHistory(record)}
                      aria-label={`删除面试记录 ${record.targetRole}`}
                      className="mr-2 shrink-0 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {deletingHistoryId === record.id ? "删除中…" : "删除"}
                    </button>
                  </div>
                );
              })}
            </div>
            <LoadMoreButton
              hasMore={hasMoreHistory}
              isLoading={isLoadingMoreHistory}
              onClick={() => void handleLoadMoreHistory()}
              label="加载更多面试记录"
            />
            </>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
              还没有模拟面试记录。选择目标岗位开始第一场练习。
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
