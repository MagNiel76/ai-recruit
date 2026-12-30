import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  SparklesIcon,
  TargetIcon,
} from "@/components/icons";
import { CandidateDetailToolbar } from "@/components/workbench/candidate-detail-toolbar";
import { ResumeAiAnalysisSection } from "@/components/workbench/resume-ai-analysis";
import { ResumeCandidateProfile } from "@/components/workbench/resume-result-view";
import {
  Avatar,
  ButtonLink,
  Panel,
  PanelHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/workbench/ui";
import {
  candidateStageLabel,
  type CandidateStage,
  type RecruiterCandidateMatch,
} from "@/lib/recruiters/types";
import { requirePageUser } from "@/lib/server/page-auth";
import { getRecruiterCandidate } from "@/lib/server/recruiter-data";

export const metadata: Metadata = {
  title: "候选人详情",
};

const stageTones: Record<CandidateStage, BadgeTone> = {
  new: "slate",
  screening: "emerald",
  interview: "amber",
  offer: "blue",
  archived: "slate",
};

const matchLevelMeta: Record<
  RecruiterCandidateMatch["matchLevel"],
  { label: string; tone: BadgeTone }
> = {
  strong: { label: "强匹配", tone: "emerald" },
  good: { label: "较匹配", tone: "blue" },
  moderate: { label: "部分匹配", tone: "amber" },
  low: { label: "匹配度较低", tone: "slate" },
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

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default async function RecruiterCandidateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("recruiter");
  const { id } = await params;
  const candidate = await getRecruiterCandidate(user.id, id);
  if (!candidate) notFound();

  const descriptionParts = [
    candidate.roleTitle,
    candidate.currentCompany,
    candidate.location,
  ].filter(Boolean);

  return (
    <>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            候选人详情
          </p>
          <div className="mt-3 flex items-center gap-3.5">
            <Avatar
              initials={Array.from(candidate.name)[0] ?? "候"}
              tone="navy"
              size="lg"
            />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-navy-950 sm:text-[1.85rem]">
                {candidate.name}
              </h1>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                {descriptionParts.length > 0
                  ? descriptionParts.join(" · ")
                  : "职位、公司与城市信息待核实"}
              </p>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <ButtonLink href="#ai-analysis" icon={<SparklesIcon className="h-4 w-4" />}>
            {candidate.analysisHistory.length > 0
              ? "查看 AI 深析历史"
              : "开始 AI 深析"}
          </ButtonLink>
          <ButtonLink
            href="/recruiters/candidates"
            variant="secondary"
            icon={<ArrowLeftIcon className="h-4 w-4" />}
          >
            返回候选人列表
          </ButtonLink>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="flex flex-col gap-5 xl:col-span-4">
          <Panel className="p-5 sm:p-6">
            <PanelHeader
              title="候选人操作"
              description="收藏、阶段、下载简历与数据删除"
              action={
                <StatusBadge tone={stageTones[candidate.stage]}>
                  {candidateStageLabel(candidate.stage)}
                </StatusBadge>
              }
            />
            <CandidateDetailToolbar
              candidateId={candidate.id}
              resumeId={candidate.resume.id}
              initialFavorite={candidate.isFavorite}
              initialStage={candidate.stage}
            />
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader
              title="候选人信息"
              description="来自简历解析与候选人档案"
            />
            <dl className="mt-4 space-y-3 text-xs">
              <div>
                <dt className="text-slate-500">邮箱</dt>
                <dd className="mt-1 break-all font-medium text-navy-950">
                  {candidate.email ?? "未识别"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">电话</dt>
                <dd className="mt-1 font-medium text-navy-950">
                  {candidate.phone ?? "未识别"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">所在城市</dt>
                <dd className="mt-1 font-medium text-navy-950">
                  {candidate.location ?? "未识别"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">工作年限（规则估算）</dt>
                <dd className="mt-1 font-medium text-navy-950">
                  {candidate.yearsLabel ?? "无法可靠计算"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">原始简历</dt>
                <dd className="mt-1 break-all font-medium text-navy-950">
                  {candidate.resume.fileName}
                </dd>
                <p className="mt-1 text-[11px] text-slate-500">
                  {candidate.resume.fileType.toUpperCase()} ·{" "}
                  {formatFileSize(candidate.resume.fileSize)} ·{" "}
                  {candidate.resume.characterCount} 字符
                </p>
              </div>
              <div>
                <dt className="text-slate-500">入库时间</dt>
                <dd className="mt-1 text-slate-600">
                  {formatDate(candidate.createdAt)}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader
              title="匹配记录"
              description="与该候选人关联的真实人岗匹配结果"
              action={
                <StatusBadge tone="slate">
                  {candidate.matches.length} 条
                </StatusBadge>
              }
            />
            {candidate.matches.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {candidate.matches.map((match) => {
                  const meta = matchLevelMeta[match.matchLevel];
                  return (
                    <Link
                      key={match.id}
                      href={`/recruiters/matching?candidateId=${candidate.id}&jobId=${match.jobId}`}
                      className="group flex items-center gap-3 rounded-2xl border border-slate-100 bg-[#fbfdff] p-3.5 transition-colors hover:border-blue-200 hover:bg-blue-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-blue-700 ring-1 ring-slate-200">
                        <TargetIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-navy-950 group-hover:text-blue-700">
                          {match.jobTitle}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <StatusBadge tone={meta.tone}>
                            {meta.label}
                          </StatusBadge>
                          <span>{formatDate(match.createdAt)}</span>
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-lg font-bold leading-none text-blue-700">
                          {match.overallScore}
                          <span className="text-[10px] font-medium text-slate-500">
                          分
                          </span>
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
                <p>还没有该候选人的匹配记录。</p>
                <Link
                  href={`/recruiters/matching?candidateId=${candidate.id}`}
                  className="mt-2 inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-800"
                >
                  前往人岗匹配
                  <ArrowRightIcon className="h-3 w-3" />
                </Link>
              </div>
            )}
          </Panel>
        </div>

        <div className="xl:col-span-8">
          <Panel className="p-5 sm:p-6">
            <PanelHeader
              title="简历原文与结构化档案"
              description={`${candidate.resume.fileName} · 已提取 ${candidate.resume.characterCount} 个字符`}
              action={<StatusBadge tone="blue">解析结果已保存</StatusBadge>}
            />

            <details className="group mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 [&::-webkit-details-marker]:hidden">
                查看提取的原始文本
                <ChevronDownIcon className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
              </summary>
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words border-t border-slate-100 bg-[#fbfdff] px-4 py-3 font-sans text-xs leading-6 text-slate-600">
                {candidate.resume.parsed.extractedText}
              </pre>
            </details>

            <div className="mt-5">
              <ResumeCandidateProfile result={candidate.resume.parsed} />
            </div>
          </Panel>
        </div>
      </div>

      <ResumeAiAnalysisSection
        candidateId={candidate.id}
        initialData={candidate.latestAnalysis?.data ?? null}
        initialHistory={candidate.analysisHistory}
      />
    </>
  );
}
