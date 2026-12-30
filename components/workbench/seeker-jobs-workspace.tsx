"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRightIcon,
  FileTextIcon,
  SparklesIcon,
  TargetIcon,
} from "@/components/icons";
import {
  AlertTriangleIcon,
  ShieldCheckIcon,
} from "@/components/workbench/resume-parser-icons";
import { SeekerResumeUpload } from "@/components/workbench/seeker-resume-upload";
import { MatchResults } from "@/components/workbench/recruiter-matching-workspace";
import { NextStepPanel } from "@/components/workbench/next-step-panel";
import { LoadMoreButton } from "@/components/workbench/load-more-button";
import {
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";
import { MATCH_LEVEL_META } from "@/lib/matching/types";
import type {
  SeekerMatchRecord,
  SeekerResumeSummary,
} from "@/lib/seeker/types";

const levelBadge: Record<
  SeekerMatchRecord["matchLevel"],
  "emerald" | "blue" | "amber" | "slate"
> = {
  strong: "emerald",
  good: "blue",
  moderate: "amber",
  low: "slate",
};

export function SeekerJobsWorkspace({
  initialResumes,
  initialMatches,
  defaultResumeId,
}: {
  initialResumes: SeekerResumeSummary[];
  initialMatches: SeekerMatchRecord[];
  defaultResumeId?: string | null;
}) {
  const initialResumeId =
    initialResumes.find((item) => item.id === defaultResumeId)?.id ??
    (defaultResumeId
      ? initialMatches.find((item) => item.resumeId === defaultResumeId)
          ?.resumeId ?? null
      : initialMatches[0]?.resumeId ?? initialResumes[0]?.id ?? "");
  const initialMatch =
    defaultResumeId
      ? initialMatches.find((item) => item.resumeId === initialResumeId) ??
        null
      : initialMatches[0] ?? null;
  const resolvedResumeId =
    initialResumeId ?? initialResumes[0]?.id ?? "";

  const [resumes, setResumes] =
    useState<SeekerResumeSummary[]>(initialResumes);
  const [selectedResumeId, setSelectedResumeId] =
    useState(resolvedResumeId);
  const [targetTitle, setTargetTitle] = useState(
    initialMatch?.targetTitle ?? "",
  );
  const [targetDescription, setTargetDescription] = useState(
    initialMatch?.targetDescription ?? "",
  );
  const [matches, setMatches] =
    useState<SeekerMatchRecord[]>(initialMatches);
  const [currentMatch, setCurrentMatch] =
    useState<SeekerMatchRecord | null>(initialMatch);
  const [isLoading, setIsLoading] = useState(false);
  const [deletingMatchId, setDeletingMatchId] = useState<string | null>(null);
  const [isLoadingMoreMatches, setIsLoadingMoreMatches] = useState(false);
  const [hasMoreMatches, setHasMoreMatches] = useState(initialMatches.length >= 10);
  const [error, setError] = useState<string | null>(null);

  const selectedResume = resumes.find(
    (item) => item.id === selectedResumeId,
  );
  const descriptionLength = targetDescription.trim().length;

  function handleUploaded(resume: SeekerResumeSummary) {
    setResumes((previous) => [resume, ...previous]);
    setSelectedResumeId(resume.id);
    setCurrentMatch(null);
    setError(null);
  }

  function showHistory(match: SeekerMatchRecord) {
    setSelectedResumeId(match.resumeId);
    setTargetTitle(match.targetTitle);
    setTargetDescription(match.targetDescription);
    setCurrentMatch(match);
    setError(null);
    requestAnimationFrame(() => {
      document
        .getElementById("match-result-panel")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function handleDeleteMatch(match: SeekerMatchRecord) {
    if (isLoading || deletingMatchId) return;
    if (
      !window.confirm(
        `确定删除匹配记录「${match.targetTitle}」吗？删除后无法恢复，不删除原简历。`,
      )
    ) {
      return;
    }
    setDeletingMatchId(match.id);
    setError(null);
    try {
      const response = await fetch(`/api/job-seekers/matches/${match.id}`, {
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
    if (isLoading) return;
    setError(null);
    if (!selectedResumeId) {
      setError("请先选择或上传一份简历。");
      return;
    }
    const title = targetTitle.trim();
    const description = targetDescription.trim();
    if (!title) {
      setError("请输入目标岗位名称。");
      return;
    }
    if (title.length > 120) {
      setError("目标岗位名称不能超过 120 个字符。");
      return;
    }
    if (description.length < 80) {
      setError("目标岗位描述至少需要 80 个字符，才能逐项核对证据。");
      return;
    }
    if (description.length > 15_000) {
      setError("目标岗位描述不能超过 15,000 个字符。");
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/job-seekers/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeId: selectedResumeId,
          targetTitle: title,
          targetDescription: description,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: SeekerMatchRecord }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "岗位匹配失败，请稍后重试。"
            : "岗位匹配失败，请稍后重试。",
        );
        return;
      }
      setCurrentMatch(payload.data);
      setMatches((previous) =>
        [
          payload.data,
          ...previous.filter((item) => item.id !== payload.data.id),
        ],
      );
      requestAnimationFrame(() => {
        document
          .getElementById("match-result-panel")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch {
      setError("无法连接 AI 匹配服务，请稍后重试。");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleLoadMoreMatches() {
    if (isLoadingMoreMatches) return;
    setIsLoadingMoreMatches(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/job-seekers/matches?limit=10&offset=${matches.length}`,
      );
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: SeekerMatchRecord[] }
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
      setHasMoreMatches(incoming.length === 10);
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
          title="用真实简历匹配目标岗位"
          description="选择简历并输入目标岗位描述。DeepSeek 逐项提取要求与证据，服务端按固定规则计算综合匹配度。"
          action={<StatusBadge tone="blue">不臆测经历</StatusBadge>}
        />

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="seeker-match-resume-select"
                className="text-xs font-semibold text-slate-700"
              >
                我的简历
              </label>
              <SeekerResumeUpload compact onUploaded={handleUploaded} />
            </div>
            <select
              id="seeker-match-resume-select"
              value={selectedResumeId}
              disabled={isLoading || resumes.length === 0}
              onChange={(event) => {
                setSelectedResumeId(event.target.value);
                setCurrentMatch(null);
                setError(null);
              }}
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
            <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
              {selectedResume
                ? `${selectedResume.headline || "职位方向未识别"} · ${
                    selectedResume.yearsLabel || "年限待核实"
                  } · ${selectedResume.characterCount} 字符`
                : "请先上传一份 PDF 或 DOCX 简历。"}
            </p>
          </div>

          <div className="block">
            <label
              htmlFor="seeker-target-title"
              className="text-xs font-semibold text-slate-700"
            >
              目标岗位名称
            </label>
            <input
              id="seeker-target-title"
              value={targetTitle}
              onChange={(event) => setTargetTitle(event.target.value)}
              disabled={isLoading}
              maxLength={120}
              placeholder="例如：高级数据分析师"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Link
                href="/job-seekers/resume"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800"
              >
                管理我的简历
                <ArrowRightIcon className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>

        <label className="mt-4 block">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-700">
              目标岗位描述
            </span>
            <span
              className={`text-[11px] ${
                descriptionLength > 15_000
                  ? "text-rose-600"
                  : "text-slate-500"
              }`}
            >
              {descriptionLength.toLocaleString("zh-CN")} / 15,000
            </span>
          </div>
          <textarea
            value={targetDescription}
            onChange={(event) => setTargetDescription(event.target.value)}
            disabled={isLoading}
            rows={9}
            maxLength={15_500}
            placeholder="粘贴目标岗位的完整职责与任职要求，至少 80 个字符。\n\n示例：负责会员增长与经营分析……任职要求：熟练掌握 SQL、Python……"
            className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
          />
          <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
            请确保目标岗位文字真实、完整。模型不会凭空补全未写出的要求，也不会依据性别、年龄、籍贯等敏感特征评分。
          </p>
        </label>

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
              点击后，服务端会将选中的简历文字与目标岗位描述发送给 DeepSeek，结果会保存到当前账号的匹配记录。
            </p>
          </div>
          <button
            type="button"
            disabled={isLoading || resumes.length === 0}
            onClick={() => void handleMatch()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? (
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
                开始 AI 岗位匹配
              </>
            )}
          </button>
        </div>
        {isLoading ? (
          <p role="status" className="mt-2 text-right text-[11px] text-slate-500">
            正在生成五个维度判断和证据，通常需要二十秒左右。
          </p>
        ) : null}
      </Panel>

      {currentMatch ? (
        <MatchResults
          match={{
            candidateName: currentMatch.resumeName,
            jobTitle: currentMatch.targetTitle,
            createdAt: currentMatch.createdAt,
            model: currentMatch.model,
            usage: currentMatch.usage,
            overallScore: currentMatch.overallScore,
            matchLevel: currentMatch.matchLevel,
            analysis: currentMatch.analysis,
            scoring: currentMatch.scoring,
          }}
        />
      ) : null}

      {currentMatch ? (
        <NextStepPanel
          title="匹配结果已保存，继续用到下一步"
          description="把这次匹配的目标岗位带入模拟面试，或根据差距回到简历优化。两者都会沿用当前简历与目标岗位信息。"
          links={[
            {
              href: `/job-seekers/resume-optimizer?resumeId=${currentMatch.resumeId}`,
              title: "根据匹配结果优化简历表达",
              description: "针对真实差距回到简历优化，不新增不存在的经历或数字。",
              actionLabel: "去优化简历",
            },
            {
              href: `/job-seekers/interview?resumeId=${currentMatch.resumeId}&targetRole=${encodeURIComponent(currentMatch.targetTitle)}&new=1`,
              title: "用这个岗位练习模拟面试",
              description:
                "带入当前岗位名称与描述，生成 5 道针对性问题。",
              actionLabel: "开始模拟面试",
              handoff: {
                resumeId: currentMatch.resumeId,
                targetRole: currentMatch.targetTitle,
                jobDescription: currentMatch.targetDescription,
              },
            },
          ]}
        />
      ) : null}

      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="我的匹配记录"
          description="已保存的目标岗位匹配结果，点击查看或删除单条记录"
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
                          {match.resumeName} → {match.targetTitle}
                        </p>
                        <StatusBadge tone={levelBadge[match.matchLevel]}>
                          {meta.label}
                        </StatusBadge>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {new Intl.DateTimeFormat("zh-CN", {
                          year: "numeric",
                          month: "2-digit",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                          timeZone: "Asia/Shanghai",
                        }).format(new Date(match.createdAt))}{" "}
                        · {match.model} · 共{" "}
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
                    disabled={isLoading || deletingMatchId !== null}
                    onClick={() => void handleDeleteMatch(match)}
                    aria-label={`删除匹配记录 ${match.targetTitle}`}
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
            还没有保存的匹配记录。选择简历并输入目标岗位描述后开始匹配，结果会保存到你的账号。
          </div>
        )}
      </Panel>
    </div>
  );
}
