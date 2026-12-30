"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  CheckIcon,
  ChevronDownIcon,
  SparklesIcon,
  TargetIcon,
  TrendingUpIcon,
  UsersIcon,
} from "@/components/icons";
import {
  AlertTriangleIcon,
  ShieldCheckIcon,
} from "@/components/workbench/resume-parser-icons";
import {
  Avatar,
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
  MATCH_DIMENSION_DEFINITIONS,
  MATCH_LEVEL_META,
  MATCH_STATUS_META,
  type MatchAnalysis,
  type MatchCriterion,
  type MatchCriterionStatus,
  type MatchDimensionKey,
  type MatchLevel,
  type MatchScoring,
} from "@/lib/matching/types";
import type {
  RecruiterCandidateSummary,
  RecruiterJobSummary,
  RecruiterMatchRecord,
} from "@/lib/recruiters/types";
import type { ResumeAiUsage } from "@/lib/resume-ai/types";

const statusTone: Record<MatchCriterionStatus, BadgeTone> = {
  matched: "emerald",
  partial: "cyan",
  gap: "amber",
  unverified: "amber",
  not_applicable: "slate",
};

const dimensionTone: Record<MatchDimensionKey, ProgressTone> = {
  skills: "blue",
  responsibilities: "cyan",
  workExperience: "navy",
  projectExperience: "emerald",
  educationAndBonus: "amber",
};

const levelTone: Record<
  RecruiterMatchRecord["matchLevel"],
  { badge: BadgeTone; progress: ProgressTone }
> = {
  strong: { badge: "emerald", progress: "emerald" },
  good: { badge: "blue", progress: "blue" },
  moderate: { badge: "amber", progress: "amber" },
  low: { badge: "slate", progress: "cyan" },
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

function EvidenceGroup({
  label,
  quotes,
  tone,
}: {
  label: string;
  quotes: string[];
  tone: "jd" | "resume";
}) {
  if (quotes.length === 0) return null;
  const classes =
    tone === "jd"
      ? "border-blue-100 bg-blue-50/40"
      : "border-emerald-100 bg-emerald-50/40";
  return (
    <div className={`rounded-xl border p-3 ${classes}`}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
        {label}
      </p>
      <ul className="mt-1.5 space-y-1">
        {quotes.map((quote, index) => (
          <li
            key={`${index}-${quote}`}
            className="break-words text-[11px] leading-5 text-slate-600"
          >
            “{quote}”
          </li>
        ))}
      </ul>
    </div>
  );
}

function CriterionCard({ criterion }: { criterion: MatchCriterion }) {
  const meta = MATCH_STATUS_META[criterion.status];
  return (
    <article className="rounded-2xl border border-slate-100 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge tone={statusTone[criterion.status]}>
          {meta.label}
        </StatusBadge>
        <span className="text-[10px] text-slate-500">
          {meta.credit === null ? "不适用项不计入" : `状态计分 ${meta.credit}`}
        </span>
      </div>
      <p className="mt-2.5 break-words text-sm font-semibold leading-6 text-navy-950">
        {criterion.requirement}
      </p>
      <p className="mt-1.5 break-words text-xs leading-6 text-slate-600">
        {criterion.note}
      </p>
      {criterion.jdEvidence.length > 0 ||
      criterion.resumeEvidence.length > 0 ? (
        <div className="mt-3 grid gap-2.5 md:grid-cols-2">
          <EvidenceGroup
            label="JD 原文"
            quotes={criterion.jdEvidence}
            tone="jd"
          />
          <EvidenceGroup
            label="简历原文"
            quotes={criterion.resumeEvidence}
            tone="resume"
          />
        </div>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-[#fbfdff] px-3 py-2 text-[11px] text-slate-500">
          该要求不适用于当前 JD，因此不计分。
        </p>
      )}
    </article>
  );
}

function EvidenceBlock({
  jdEvidence,
  resumeEvidence,
}: {
  jdEvidence: string[];
  resumeEvidence: string[];
}) {
  if (jdEvidence.length === 0 && resumeEvidence.length === 0) {
    return (
      <p className="mt-2 text-[11px] text-slate-500">
        未提供可直接引用的原文。
      </p>
    );
  }
  return (
    <div className="mt-3 grid gap-2.5 md:grid-cols-2">
      <EvidenceGroup label="JD 原文" quotes={jdEvidence} tone="jd" />
      <EvidenceGroup
        label="简历原文"
        quotes={resumeEvidence}
        tone="resume"
      />
    </div>
  );
}

export type MatchResultViewData = {
  candidateName: string;
  jobTitle: string;
  createdAt: string;
  model: string;
  usage: ResumeAiUsage;
  overallScore: number;
  matchLevel: MatchLevel;
  analysis: MatchAnalysis;
  scoring: MatchScoring;
};

export function MatchResults({ match }: { match: MatchResultViewData }) {
  const { scoring, analysis } = match;
  const level = MATCH_LEVEL_META[scoring.matchLevel];
  const tones = levelTone[scoring.matchLevel];

  return (
    <div
      id="match-result-panel"
      className="scroll-mt-[92px] space-y-5"
    >
      <Panel className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
              匹配结果
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-navy-950 sm:text-2xl">
              {match.candidateName} × {match.jobTitle}
            </h2>
            <p className="mt-1.5 text-xs text-slate-500">
              生成于 {formatDate(match.createdAt)} · DeepSeek 真实分析 · 已保存到匹配记录
            </p>
          </div>
          <StatusBadge tone={tones.badge}>{level.label}</StatusBadge>
        </div>

        <div className="mt-5 grid gap-5 rounded-2xl border border-blue-100/80 bg-gradient-to-br from-[#f4f8ff] via-white to-white p-4 sm:grid-cols-[auto_1fr] sm:p-5">
          <div className="flex items-center gap-4">
            <ProgressRing
              value={scoring.overallScore}
              size="lg"
              tone={tones.progress}
            />
            <div>
              <p className="text-xs text-slate-500">综合匹配度</p>
              <p className="mt-1 text-3xl font-semibold leading-none tracking-tight text-navy-950">
                {scoring.overallScore}
                <span className="text-sm font-medium text-slate-500"> / 100</span>
              </p>
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                {level.description}
              </p>
            </div>
          </div>
          <div className="min-w-0 sm:border-l sm:border-blue-100 sm:pl-5">
            <p className="text-xs font-semibold text-navy-950">综合判断</p>
            <p className="mt-2 break-words text-sm leading-7 text-slate-600">
              {analysis.summary}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-500">
              <StatusBadge tone="slate">
                模型：{match.model}
              </StatusBadge>
              <StatusBadge tone="slate">
                本次共 {match.usage.totalTokens.toLocaleString("zh-CN")} Token
              </StatusBadge>
              <StatusBadge tone="blue">
                规则版本 {scoring.rulesVersion}
              </StatusBadge>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
          <div className="flex items-start gap-2.5">
            <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-navy-950">
                评分规则：模型不直接给总分，由服务端按固定公式计算
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {MATCH_DIMENSION_DEFINITIONS.map((definition) => (
                  <span
                    key={definition.key}
                    className="rounded-full border border-white bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                  >
                    {definition.label}{" "}
                    {Math.round(definition.weight * 100)}%
                  </span>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-5 text-slate-600">
                每条判断状态计分：匹配 = 1，部分匹配 = 0.5，能力差距 = 0，待核实 = 0，不适用项不计入。每个维度的分项等权，维度分 = 平均得分 × 100；综合分 = Σ（维度分 × 固定权重）÷ 纳入计算的权重，四舍五入取整。
              </p>
              <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
                分数仅反映当前简历与当前 JD 的文字证据匹配程度，不代表候选人能力上限，也不构成录用或淘汰决定。
              </p>
            </div>
          </div>
        </div>
      </Panel>

      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="分维度评分与逐条证据"
          description="每个维度都可以展开查看模型识别的要求、状态、判断说明与双侧原文证据"
          action={
            <StatusBadge tone="slate">
              {MATCH_DIMENSION_DEFINITIONS.length} 个维度
            </StatusBadge>
          }
        />
        <div className="mt-4 space-y-3">
          {MATCH_DIMENSION_DEFINITIONS.map((definition, index) => {
            const dimension = analysis.dimensions[definition.key];
            const score = scoring.dimensionScores[definition.key];
            return (
              <details
                key={definition.key}
                open={index === 0}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <summary className="flex cursor-pointer list-none flex-col gap-3 px-4 py-4 transition-colors hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 [&::-webkit-details-marker]:hidden sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                      {definition.key === "skills" ? (
                        <TargetIcon className="h-4 w-4" />
                      ) : definition.key === "responsibilities" ? (
                        <BriefcaseIcon className="h-4 w-4" />
                      ) : definition.key === "workExperience" ? (
                        <UsersIcon className="h-4 w-4" />
                      ) : definition.key === "projectExperience" ? (
                        <SparklesIcon className="h-4 w-4" />
                      ) : (
                        <TrendingUpIcon className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-navy-950">
                        {definition.label}
                        <span className="ml-2 text-[11px] font-normal text-slate-500">
                          权重 {Math.round(definition.weight * 100)}%
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] leading-5 text-slate-500">
                        {definition.description}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
                        <span>匹配 {score.matchedCount}</span>
                        <span>部分 {score.partialCount}</span>
                        <span>差距 {score.gapCount}</span>
                        <span>待核实 {score.unverifiedCount}</span>
                        {score.notApplicableCount > 0 ? (
                          <span>不适用 {score.notApplicableCount}</span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 sm:min-w-[190px]">
                    <div className="min-w-0 flex-1">
                      <ProgressBar
                        value={score.score ?? 0}
                        tone={dimensionTone[definition.key]}
                        label={`${definition.label} ${score.score ?? 0} 分`}
                      />
                    </div>
                    <span className="w-12 text-right text-base font-bold text-navy-950">
                      {score.score === null ? "—" : `${score.score} 分`}
                    </span>
                    <ChevronDownIcon className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                  </div>
                </summary>
                <div className="border-t border-slate-100 bg-[#fbfdff] px-4 py-4">
                  <p className="text-xs leading-6 text-slate-600">
                    {dimension.summary}
                  </p>
                  <div className="mt-3 space-y-2.5">
                    {dimension.criteria.map((criterion, criterionIndex) => (
                      <CriterionCard
                        key={`${definition.key}-${criterionIndex}`}
                        criterion={criterion}
                      />
                    ))}
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel className="p-5 sm:p-6">
          <PanelHeader
            title="匹配优势"
            description="同时具备 JD 要求与简历事实证据的积极信号"
            action={
              <StatusBadge tone="emerald">
                {analysis.strengths.length} 项
              </StatusBadge>
            }
          />
          {analysis.strengths.length > 0 ? (
            <div className="mt-4 space-y-3">
              {analysis.strengths.map((strength, index) => (
                <article
                  key={`${index}-${strength.title}`}
                  className="rounded-2xl border border-emerald-100 bg-emerald-50/30 p-4"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                      <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-semibold text-navy-950">
                        {strength.title}
                      </h4>
                      <p className="mt-1.5 break-words text-xs leading-6 text-slate-600">
                        {strength.detail}
                      </p>
                      <EvidenceBlock
                        jdEvidence={strength.jdEvidence}
                        resumeEvidence={strength.resumeEvidence}
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
              本次未识别到同时具备 JD 和简历双侧证据的优势项，请结合维度明细核实。
            </p>
          )}
        </Panel>

        <Panel className="p-5 sm:p-6">
          <PanelHeader
            title="能力差距"
            description="与目标岗位直接相关的能力、经历或证据差距，以及候选人可执行的提升建议"
            action={
              <StatusBadge tone="amber">
                {analysis.gaps.length} 项
              </StatusBadge>
            }
          />
          {analysis.gaps.length > 0 ? (
            <div className="mt-4 space-y-3">
              {analysis.gaps.map((gap, index) => (
                <article
                  key={`${index}-${gap.title}`}
                  className="rounded-2xl border border-amber-100 bg-amber-50/30 p-4"
                >
                  <div className="flex items-start gap-3">
                    <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-semibold text-navy-950">
                        {gap.title}
                      </h4>
                      <p className="mt-1.5 break-words text-xs leading-6 text-slate-600">
                        {gap.detail}
                      </p>
                      <p className="mt-2 rounded-xl border border-amber-100 bg-white/80 px-3 py-2 text-[11px] leading-5 text-slate-600">
                        <span className="font-semibold text-navy-950">
                          核实建议：
                        </span>
                        {gap.verificationSuggestion}
                      </p>
                      <p className="mt-2 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2 text-[11px] leading-5 text-blue-950/80">
                        <span className="font-semibold text-blue-900">
                          提升建议：
                        </span>
                        {gap.improvementSuggestion ||
                          "请结合上述短板与待核实信息，以真实经历补充证据并补强岗位所需能力。"}
                      </p>
                      <EvidenceBlock
                        jdEvidence={gap.jdEvidence}
                        resumeEvidence={gap.resumeEvidence}
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
              本次未识别到与目标岗位直接相关的明确差距，仍建议结合面试核实。
            </p>
          )}
        </Panel>
      </div>

      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="待核实信息"
          description="会影响匹配判断、需要材料补充或面试确认的事项"
          action={
            <StatusBadge tone="slate">
              {analysis.verificationItems.length} 项
            </StatusBadge>
          }
        />
        {analysis.verificationItems.length > 0 ? (
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {analysis.verificationItems.map((item, index) => (
              <article
                key={`${index}-${item.item}`}
                className="rounded-2xl border border-slate-200 bg-[#fbfdff] p-4"
              >
                <h4 className="text-sm font-semibold text-navy-950">
                  {item.item}
                </h4>
                <p className="mt-1.5 text-xs leading-6 text-slate-600">
                  {item.reason}
                </p>
                <EvidenceBlock
                  jdEvidence={item.jdEvidence}
                  resumeEvidence={item.resumeEvidence}
                />
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
            本次匹配未列出额外的待核实事项，请仍以原简历和面试为准。
          </p>
        )}
      </Panel>
    </div>
  );
}

export function RecruiterMatchingWorkspace({
  candidates,
  jobs,
  initialMatches,
  defaultCandidateId,
  defaultJobId,
}: {
  candidates: RecruiterCandidateSummary[];
  jobs: RecruiterJobSummary[];
  initialMatches: RecruiterMatchRecord[];
  defaultCandidateId?: string | null;
  defaultJobId?: string | null;
}) {
  const initialCandidateId =
    candidates.find((item) => item.id === defaultCandidateId)?.id ??
    initialMatches[0]?.candidateId ??
    candidates[0]?.id ??
    "";
  const initialJobId =
    jobs.find((item) => item.id === defaultJobId)?.id ??
    initialMatches[0]?.jobId ??
    jobs[0]?.id ??
    "";
  const initialMatch =
    defaultCandidateId || defaultJobId
      ? initialMatches.find(
          (item) =>
            item.candidateId === initialCandidateId &&
            item.jobId === initialJobId,
        ) ?? null
      : initialMatches[0] ?? null;

  const [selectedCandidateId, setSelectedCandidateId] =
    useState(initialCandidateId);
  const [selectedJobId, setSelectedJobId] = useState(initialJobId);
  const [matches, setMatches] =
    useState<RecruiterMatchRecord[]>(initialMatches);
  const [currentMatch, setCurrentMatch] =
    useState<RecruiterMatchRecord | null>(initialMatch);
  const [isMatching, setIsMatching] = useState(false);
  const [deletingMatchId, setDeletingMatchId] = useState<string | null>(null);
  const [isLoadingMoreMatches, setIsLoadingMoreMatches] = useState(false);
  const [hasMoreMatches, setHasMoreMatches] = useState(initialMatches.length >= 8);
  const [error, setError] = useState<string | null>(null);

  const selectedCandidate =
    candidates.find((item) => item.id === selectedCandidateId) ?? null;
  const selectedJob = jobs.find((item) => item.id === selectedJobId) ?? null;
  const canRun =
    Boolean(selectedCandidateId) &&
    Boolean(selectedJobId) &&
    !isMatching;

  function selectPair(candidateId: string, jobId: string) {
    setError(null);
    const existing = matches.find(
      (item) => item.candidateId === candidateId && item.jobId === jobId,
    );
    setCurrentMatch(existing ?? null);
  }

  function handleCandidateChange(value: string) {
    setSelectedCandidateId(value);
    selectPair(value, selectedJobId);
  }

  function handleJobChange(value: string) {
    setSelectedJobId(value);
    selectPair(selectedCandidateId, value);
  }

  function showHistory(match: RecruiterMatchRecord) {
    setSelectedCandidateId(match.candidateId);
    setSelectedJobId(match.jobId);
    setCurrentMatch(match);
    setError(null);
    requestAnimationFrame(() => {
      document
        .getElementById("match-result-panel")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function handleDeleteMatch(match: RecruiterMatchRecord) {
    if (isMatching || deletingMatchId) return;
    if (
      !window.confirm(
        `确定删除匹配记录「${match.candidateName} × ${match.jobTitle}」吗？删除后无法恢复，不影响候选人、岗位和简历。`,
      )
    ) {
      return;
    }
    setDeletingMatchId(match.id);
    setError(null);
    try {
      const response = await fetch(`/api/recruiters/matches/${match.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "匹配记录删除失败，请稍后重试。"
            : "匹配记录删除失败，请稍后重试。",
        );
        return;
      }
      setMatches((previous) =>
        previous.filter((item) => item.id !== match.id),
      );
      if (currentMatch?.id === match.id) setCurrentMatch(null);
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setDeletingMatchId(null);
    }
  }

  async function handleMatch() {
    if (!canRun) return;
    setIsMatching(true);
    setError(null);
    try {
      const response = await fetch("/api/recruiters/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateId: selectedCandidateId,
          jobId: selectedJobId,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            ok: true;
            data: RecruiterMatchRecord;
          }
        | {
            ok: false;
            error: { message?: string };
          }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error.message || "人岗匹配失败，请稍后重试。"
            : "人岗匹配失败，请稍后重试。",
        );
        return;
      }
      setCurrentMatch(payload.data);
      setMatches((previous) => [
        payload.data,
        ...previous.filter((item) => item.id !== payload.data.id),
      ]);
      requestAnimationFrame(() => {
        document
          .getElementById("match-result-panel")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch {
      setError("无法连接本地 AI 匹配服务，请稍后重试。");
    } finally {
      setIsMatching(false);
    }
  }

  async function handleLoadMoreMatches() {
    if (isLoadingMoreMatches) return;
    setIsLoadingMoreMatches(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/recruiters/matches?limit=8&offset=${matches.length}`,
      );
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: RecruiterMatchRecord[] }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "更多匹配记录加载失败，请稍后重试。"
            : "更多匹配记录加载失败，请稍后重试。",
        );
        return;
      }
      const incoming = payload.data;
      setMatches((previous) => [
        ...previous,
        ...incoming.filter(
          (item) => !previous.some((existing) => existing.id === item.id),
        ),
      ]);
      setHasMoreMatches(incoming.length === 8);
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setIsLoadingMoreMatches(false);
    }
  }

  return (
    <div className="mt-6 space-y-5">
      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="选择候选人与招聘岗位"
          description="模型只负责逐项判断并给出证据；综合匹配度由服务端按固定权重与评分规则计算"
          action={<StatusBadge tone="blue">证据 + 规则评分</StatusBadge>}
        />
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">
              候选人
            </span>
            <select
              value={selectedCandidateId}
              disabled={isMatching || candidates.length === 0}
              onChange={(event) => handleCandidateChange(event.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
            >
              {candidates.length === 0 ? (
                <option value="">暂无候选人</option>
              ) : null}
              {candidates.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                  {candidate.roleTitle ? ` · ${candidate.roleTitle}` : ""}
                  {candidate.currentCompany
                    ? ` · ${candidate.currentCompany}`
                    : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">
              招聘岗位
            </span>
            <select
              value={selectedJobId}
              disabled={isMatching || jobs.length === 0}
              onChange={(event) => handleJobChange(event.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
            >
              {jobs.length === 0 ? (
                <option value="">暂无岗位</option>
              ) : null}
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} · {job.company}
                  {job.status === "closed" ? " · 已关闭" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>

        {candidates.length === 0 || jobs.length === 0 ? (
          <div className="mt-4 flex flex-wrap gap-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
            {candidates.length === 0 ? (
              <Link
                href="/recruiters/resume-parser"
                className="font-semibold underline underline-offset-2"
              >
                请先上传并解析候选人简历
              </Link>
            ) : null}
            {jobs.length === 0 ? (
              <Link
                href="/recruiters/jobs"
                className="font-semibold underline underline-offset-2"
              >
                请先创建岗位并完成 JD 分析
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            {selectedCandidate ? (
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-[#fbfdff] p-4">
                <Avatar
                  initials={Array.from(selectedCandidate.name)[0] ?? "候"}
                  tone="blue"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-navy-950">
                      {selectedCandidate.name}
                    </p>
                    {selectedCandidate.isFavorite ? (
                      <StatusBadge tone="amber">已收藏</StatusBadge>
                    ) : null}
                    {selectedCandidate.hasDeepAnalysis ? (
                      <StatusBadge tone="blue">已有 AI 深析</StatusBadge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {[
                      selectedCandidate.roleTitle,
                      selectedCandidate.currentCompany,
                      selectedCandidate.location,
                      selectedCandidate.yearsLabel,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "候选人信息待补充"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedCandidate.skills.slice(0, 6).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] text-slate-600"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                  <Link
                    href={`/recruiters/candidates/${selectedCandidate.id}`}
                    className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800"
                  >
                    查看候选人详情
                    <ArrowRightIcon className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ) : null}
            {selectedJob ? (
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-[#fbfdff] p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-blue-700 ring-1 ring-slate-200">
                  <BriefcaseIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-navy-950">
                      {selectedJob.title}
                    </p>
                    <StatusBadge
                      tone={selectedJob.status === "open" ? "emerald" : "slate"}
                    >
                      {selectedJob.status === "open" ? "招聘中" : "已关闭"}
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {[
                      selectedJob.company,
                      selectedJob.department,
                      selectedJob.location,
                      selectedJob.employmentType,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedJob.structuredProfile.requiredSkills
                      .slice(0, 5)
                      .map((skill) => (
                        <span
                          key={skill.skill}
                          className="rounded-full border border-blue-100 bg-white px-2.5 py-1 text-[10px] text-blue-700"
                        >
                          {skill.skill}
                        </span>
                      ))}
                  </div>
                  <Link
                    href="/recruiters/jobs"
                    className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800"
                  >
                    查看岗位 JD 画像
                    <ArrowRightIcon className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"
          >
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-[11px] leading-5 text-slate-500">
            <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <p>
              点击后，服务端会将候选人简历文字与岗位描述发送给 DeepSeek
              逐项分析。不发送 API Key，不依据性别、年龄、籍贯等敏感特征评分，不给出自动淘汰结论。
            </p>
          </div>
          <button
            type="button"
            disabled={!canRun}
            onClick={() => void handleMatch()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isMatching ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"
                />
                DeepSeek 正在逐项核对…
              </>
            ) : (
              <>
                <TargetIcon className="h-4 w-4" />
                开始 AI 人岗匹配
              </>
            )}
          </button>
        </div>
        {isMatching ? (
          <p role="status" className="mt-2 text-right text-[11px] text-slate-500">
            正在生成五个维度判断与证据，通常需要二十秒左右。
          </p>
        ) : null}
      </Panel>

      {currentMatch ? <MatchResults match={currentMatch} /> : null}

      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="匹配记录"
          description="当前账号已保存的人岗匹配结果，点击可查看当时生成的完整依据，或删除单条记录"
          action={<StatusBadge tone="slate">{matches.length} 条</StatusBadge>}
        />
        {matches.length > 0 ? (
          <>
          <div className="mt-4 space-y-2.5">
            {matches.map((match) => {
              const active = currentMatch?.id === match.id;
              const meta = MATCH_LEVEL_META[match.matchLevel];
              return (
                <div
                  key={match.id}
                  className={`flex items-center gap-1 rounded-2xl border transition-colors ${
                    active
                      ? "border-blue-300 bg-blue-50/50"
                      : "border-slate-100 bg-[#fbfdff] hover:border-blue-200"
                  }`}
                >
                  <button
                    type="button"
                    disabled={deletingMatchId !== null}
                    onClick={() => showHistory(match)}
                    className="flex min-w-0 flex-1 flex-col gap-2 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-wait disabled:opacity-60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-navy-950">
                          {match.candidateName} × {match.jobTitle}
                        </p>
                        <StatusBadge tone={levelTone[match.matchLevel].badge}>
                          {meta.label}
                        </StatusBadge>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {formatDate(match.createdAt)} · {match.model} · 共{" "}
                        {match.usage.totalTokens.toLocaleString("zh-CN")} Token
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-xl font-bold leading-none text-blue-700">
                        {match.overallScore}
                        <span className="text-[10px] font-medium text-slate-500">
                          {" "}
                          分
                        </span>
                      </span>
                      <ArrowRightIcon className="h-4 w-4 text-slate-300" />
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isMatching || deletingMatchId !== null}
                    onClick={() => void handleDeleteMatch(match)}
                    aria-label={`删除匹配记录 ${match.candidateName} × ${match.jobTitle}`}
                    className="mr-2 shrink-0 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    {deletingMatchId === match.id ? "删除中…" : "删除"}
                  </button>
                </div>
              );
            })}
          </div>
          <LoadMoreButton
            hasMore={hasMoreMatches}
            isLoading={isLoadingMoreMatches}
            onClick={() => void handleLoadMoreMatches()}
            label="加载更多匹配记录"
          />
          </>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
            还没有保存的匹配记录。选择候选人和岗位后点击「开始 AI 人岗匹配」，结果会自动保存到此列表。
          </div>
        )}
      </Panel>
    </div>
  );
}
