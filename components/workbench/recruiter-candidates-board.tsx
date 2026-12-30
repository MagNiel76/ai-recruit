"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowRightIcon,
  FileSearchIcon,
  SparklesIcon,
  StarIcon,
} from "@/components/icons";
import {
  Avatar,
  Panel,
  ProgressRing,
  StatusBadge,
  type BadgeTone,
} from "@/components/workbench/ui";
import {
  CANDIDATE_STAGE_OPTIONS,
  candidateStageLabel,
  type CandidateStage,
  type RecruiterCandidateSummary,
} from "@/lib/recruiters/types";

const stageTones: Record<CandidateStage, BadgeTone> = {
  new: "slate",
  screening: "emerald",
  interview: "amber",
  offer: "blue",
  archived: "slate",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

export function RecruiterCandidatesBoard({
  initialCandidates,
  totalCount,
}: {
  initialCandidates: RecruiterCandidateSummary[];
  totalCount?: number;
}) {
  const router = useRouter();
  const [candidates, setCandidates] =
    useState<RecruiterCandidateSummary[]>(initialCandidates);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<"all" | CandidateStage>(
    "all",
  );
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [pendingFavoriteId, setPendingFavoriteId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const stageCounts = useMemo(() => {
    return CANDIDATE_STAGE_OPTIONS.map((option) => ({
      ...option,
      count: candidates.filter((item) => item.stage === option.value).length,
    }));
  }, [candidates]);
  const favoriteCount = candidates.filter((item) => item.isFavorite).length;
  const analyzedCount = candidates.filter((item) => item.hasDeepAnalysis).length;
  const matchedCount = candidates.filter(
    (item) => item.latestMatchScore !== null,
  ).length;

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return candidates.filter((candidate) => {
      if (favoriteOnly && !candidate.isFavorite) return false;
      if (stageFilter !== "all" && candidate.stage !== stageFilter) {
        return false;
      }
      if (!keyword) return true;
      return [
        candidate.name,
        candidate.roleTitle,
        candidate.currentCompany,
        candidate.email,
        candidate.location,
        ...candidate.skills,
      ]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(keyword));
    });
  }, [candidates, favoriteOnly, search, stageFilter]);

  const hasFilters =
    search.trim().length > 0 || stageFilter !== "all" || favoriteOnly;

  async function toggleFavorite(candidate: RecruiterCandidateSummary) {
    if (pendingFavoriteId) return;
    setPendingFavoriteId(candidate.id);
    setError(null);
    const nextValue = !candidate.isFavorite;
    try {
      const response = await fetch(
        `/api/recruiters/candidates/${candidate.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isFavorite: nextValue }),
        },
      );
      let payload: { ok?: boolean; error?: { message?: string } } | null = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok || !payload?.ok) {
        throw new Error(
          payload?.error?.message || "收藏状态更新失败，请稍后重试。",
        );
      }
      setCandidates((previous) =>
        previous
          .map((item) =>
            item.id === candidate.id
              ? { ...item, isFavorite: nextValue }
              : item,
          )
          .sort(
            (left, right) =>
              Number(right.isFavorite) - Number(left.isFavorite) ||
              new Date(right.updatedAt).getTime() -
                new Date(left.updatedAt).getTime(),
          ),
      );
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "收藏状态更新失败，请稍后重试。",
      );
    } finally {
      setPendingFavoriteId(null);
    }
  }

  return (
    <div className="mt-6 space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_20px_60px_-48px_rgba(6,22,46,0.4)]">
          <p className="text-xs font-medium text-slate-500">候选人总数（分页）</p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-navy-950">
            {totalCount ?? candidates.length}
            <span className="ml-1 text-xs font-medium text-slate-500">人</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_20px_60px_-48px_rgba(6,22,46,0.4)]">
          <p className="text-xs font-medium text-slate-500">本页已收藏</p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-amber-700">
            {favoriteCount}
            <span className="ml-1 text-xs font-medium text-slate-500">人</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_20px_60px_-48px_rgba(6,22,46,0.4)]">
          <p className="text-xs font-medium text-slate-500">本页已有 AI 深析</p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-blue-700">
            {analyzedCount}
            <span className="ml-1 text-xs font-medium text-slate-500">人</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_20px_60px_-48px_rgba(6,22,46,0.4)]">
          <p className="text-xs font-medium text-slate-500">本页已有匹配记录</p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-cyan-700">
            {matchedCount}
            <span className="ml-1 text-xs font-medium text-slate-500">人</span>
          </p>
        </div>
        {stageCounts.slice(0, 1).map((stage) => (
          <div
            key={stage.value}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_20px_60px_-48px_rgba(6,22,46,0.4)]"
          >
            <p className="text-xs font-medium text-slate-500">本页新简历待处理</p>
            <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-navy-950">
              {stage.count}
              <span className="ml-1 text-xs font-medium text-slate-500">人</span>
            </p>
          </div>
        ))}
      </div>

      <Panel className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">搜索候选人</span>
            <FileSearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜索姓名、职位、公司、技能或邮箱"
              className="w-full rounded-xl border border-slate-200 bg-[#fbfdff] py-2.5 pl-10 pr-3 text-sm text-navy-950 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-500">
            <span className="shrink-0 font-medium">阶段</span>
            <select
              value={stageFilter}
              onChange={(event) =>
                setStageFilter(event.target.value as "all" | CandidateStage)
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-navy-950 outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
            >
              <option value="all">全部阶段</option>
              {CANDIDATE_STAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-pressed={favoriteOnly}
            onClick={() => setFavoriteOnly((value) => !value)}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              favoriteOnly
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-slate-200 bg-white text-slate-600 hover:border-amber-200 hover:bg-amber-50/50"
            }`}
          >
            <StarIcon
              className="h-4 w-4"
              fill={favoriteOnly ? "currentColor" : "none"}
            />
            只看收藏
          </button>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStageFilter("all");
                setFavoriteOnly(false);
              }}
              className="rounded-xl px-3 py-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              清除筛选
            </button>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
          <span>
            当前页显示 {filtered.length} / {candidates.length} 人（共{" "}
            {totalCount ?? candidates.length} 人）
          </span>
          {stageCounts
            .filter((stage) => stage.count > 0)
            .map((stage) => (
              <span
                key={stage.value}
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1"
              >
                {stage.label} {stage.count}
              </span>
            ))}
        </div>
      </Panel>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"
        >
          {error}
        </div>
      ) : null}

      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((candidate) => (
            <article
              key={candidate.id}
              className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_20px_60px_-48px_rgba(6,22,46,0.4)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    initials={Array.from(candidate.name)[0] ?? "候"}
                    tone={candidate.isFavorite ? "navy" : "blue"}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/recruiters/candidates/${candidate.id}`}
                        className="truncate text-sm font-semibold text-navy-950 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 sm:text-base"
                      >
                        {candidate.name}
                      </Link>
                      {candidate.hasDeepAnalysis ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700 ring-1 ring-blue-100">
                          <SparklesIcon className="h-3 w-3" />
                          AI 已分析
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                      {[
                        candidate.roleTitle,
                        candidate.currentCompany,
                        candidate.location,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "职位与公司待核实"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-start gap-2">
                  <button
                    type="button"
                    aria-label={
                      candidate.isFavorite
                        ? `取消收藏 ${candidate.name}`
                        : `收藏 ${candidate.name}`
                    }
                    aria-pressed={candidate.isFavorite}
                    disabled={pendingFavoriteId === candidate.id}
                    onClick={() => void toggleFavorite(candidate)}
                    className={`grid h-9 w-9 place-items-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-wait disabled:opacity-60 ${
                      candidate.isFavorite
                        ? "border-amber-200 bg-amber-50 text-amber-600"
                        : "border-slate-200 bg-white text-slate-500 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-600"
                    }`}
                  >
                    <StarIcon
                      className="h-4 w-4"
                      fill={candidate.isFavorite ? "currentColor" : "none"}
                    />
                  </button>
                  {candidate.latestMatchScore !== null ? (
                    <div className="flex flex-col items-center">
                      <ProgressRing
                        value={candidate.latestMatchScore}
                        size="sm"
                        tone="blue"
                      />
                      <p className="mt-1 text-[9px] text-slate-500">最近匹配</p>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge tone={stageTones[candidate.stage]}>
                  {candidateStageLabel(candidate.stage)}
                </StatusBadge>
                <span className="text-[11px] text-slate-500">
                  {candidate.yearsLabel ?? "年限待核实"}
                </span>
                <span className="ml-auto text-[11px] text-slate-500">
                  更新于 {formatDate(candidate.updatedAt)}
                </span>
              </div>

              {candidate.skills.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                  {candidate.skills.slice(0, 6).map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-medium text-slate-600"
                    >
                      {skill}
                    </span>
                  ))}
                  {candidate.skills.length > 6 ? (
                    <span className="px-1 py-1 text-[10px] text-slate-500">
                      +{candidate.skills.length - 6}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {candidate.latestMatchJobTitle ? (
                <p className="mt-3 text-[11px] text-slate-500">
                  最近匹配岗位：
                  <span className="font-medium text-slate-700">
                    {candidate.latestMatchJobTitle}
                  </span>
                </p>
              ) : null}

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <span className="truncate text-[11px] text-slate-500">
                  原文件：{candidate.fileName}
                </span>
                <Link
                  href={`/recruiters/candidates/${candidate.id}`}
                  className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-blue-700 transition-colors hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  查看详情与 AI 分析
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Panel className="flex flex-col items-center justify-center px-5 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <FileSearchIcon className="h-6 w-6" />
          </span>
          <p className="mt-4 text-base font-semibold text-navy-950">
            {candidates.length === 0
              ? "还没有候选人"
              : "没有符合条件的候选人"}
          </p>
          <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
            {candidates.length === 0
              ? "上传并解析一份 PDF 或 DOCX 简历，即可在此管理候选人、收藏和 AI 分析。"
              : "请尝试调整关键词、阶段或收藏状态筛选。"}
          </p>
          {candidates.length === 0 ? (
            <Link
              href="/recruiters/resume-parser"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-navy-950 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-colors hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <SparklesIcon className="h-4 w-4" />
              上传并解析简历
            </Link>
          ) : null}
        </Panel>
      )}
    </div>
  );
}
