import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  FileSearchIcon,
  InboxIcon,
  SparklesIcon,
  TargetIcon,
  UsersIcon,
} from "@/components/icons";
import {
  Avatar,
  ButtonLink,
  PageIntro,
  Panel,
  PanelHeader,
  StatCard,
  StatusBadge,
  TextLink,
  type BadgeTone,
} from "@/components/workbench/ui";
import { WorkflowChecklist } from "@/components/workbench/workflow-checklist";
import {
  candidateStageLabel,
  type CandidateStage,
} from "@/lib/recruiters/types";
import { getRecruiterOverview } from "@/lib/server/dashboard-data";
import {
  listRecruiterMatches,
} from "@/lib/server/match-data";
import { requirePageUser } from "@/lib/server/page-auth";
import {
  getRecruiterCandidates,
} from "@/lib/server/recruiter-data";
import { listRecruiterJobs } from "@/lib/server/job-data";

export const metadata: Metadata = {
  title: "工作台",
};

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

const workflowLinks = [
  {
    href: "/recruiters/resume-parser",
    title: "解析新简历",
    description: "上传 PDF/DOCX，提取真实内容并入库为候选人。",
    icon: FileSearchIcon,
  },
  {
    href: "/recruiters/jobs",
    title: "创建岗位并分析 JD",
    description: "用 DeepSeek 生成岗位画像，识别模糊与不合理要求。",
    icon: BriefcaseIcon,
  },
  {
    href: "/recruiters/matching",
    title: "执行 AI 人岗匹配",
    description: "按固定权重和逐条证据计算可复核的匹配分。",
    icon: TargetIcon,
  },
  {
    href: "/recruiters/candidates",
    title: "管理候选人",
    description: "查看 AI 深析、收藏、阶段、原始简历和匹配记录。",
    icon: UsersIcon,
  },
];

export default async function RecruiterDashboardPage() {
  const user = await requirePageUser("recruiter");
  const [overview, candidates, jobs, matches] = await Promise.all([
    getRecruiterOverview(user.id),
    getRecruiterCandidates(user.id),
    listRecruiterJobs(user.id),
    listRecruiterMatches(user.id, 4),
  ]);
  const recentCandidates = candidates.slice(0, 4);
  const candidateForAnalysis =
    candidates.find((candidate) => !candidate.hasDeepAnalysis) ??
    candidates[0] ??
    null;
  const candidateForMatch = candidates[0] ?? null;
  const jobForMatch = jobs[0] ?? null;
  const nextAction =
    jobs.length === 0
      ? { href: "/recruiters/jobs", label: "创建第一个岗位" }
      : candidates.length === 0
        ? { href: "/recruiters/resume-parser", label: "导入第一份简历" }
        : !overview.analyzedCandidates && candidateForAnalysis
          ? {
              href: `/recruiters/candidates/${candidateForAnalysis.id}#ai-analysis`,
              label: "开始 AI 简历深析",
            }
          : { href: "/recruiters/matching", label: "进入人岗匹配" };
  const workflowSteps = [
    {
      title: "创建岗位并分析 JD",
      description: "保存真实岗位描述，生成结构化画像并识别不合理要求。",
      done: overview.totalJobs > 0,
      href: "/recruiters/jobs",
      actionLabel: "创建岗位",
    },
    {
      title: "导入并解析简历",
      description: "上传 PDF/DOCX，提取真实内容并保存为候选人。",
      done: candidates.length > 0,
      href: "/recruiters/resume-parser",
      actionLabel: "导入简历",
    },
    {
      title: "AI 深析候选人",
      description: "打开候选人详情，查看优势、风险、原文证据与面试问题。",
      done: overview.analyzedCandidates > 0,
      locked: candidates.length === 0,
      href:
        candidateForAnalysis
          ? `/recruiters/candidates/${candidateForAnalysis.id}#ai-analysis`
          : undefined,
      actionLabel: "查看候选人",
    },
    {
      title: "人岗匹配",
      description: "选择候选人与岗位，查看五维分、原文证据和核实建议。",
      done: overview.matches > 0,
      locked: jobs.length === 0 || candidates.length === 0,
      href:
        candidateForMatch && jobForMatch
          ? `/recruiters/matching?candidateId=${candidateForMatch.id}&jobId=${jobForMatch.id}`
          : "/recruiters/matching",
      actionLabel: "开始匹配",
    },
  ];

  return (
    <>
      <PageIntro
        eyebrow="工作台"
        title="招聘工作台"
        description="从简历、岗位 JD 到有证据的 AI 匹配，集中管理当前账号的真实候选人、岗位和分析记录。"
        actions={
          <>
            <ButtonLink href={nextAction.href}>{nextAction.label}</ButtonLink>
            <ButtonLink
              href={jobs.length === 0 ? "/recruiters/resume-parser" : "/recruiters/jobs"}
              variant="secondary"
            >
              {jobs.length === 0 ? "导入简历" : "管理岗位"}
            </ButtonLink>
          </>
        }
      />

      <div className="mt-6">
        <WorkflowChecklist
          title="开始使用：完成一次完整招聘评估"
          description="完成状态来自当前账号真实记录。每一步只使用你自己的岗位、简历与匹配数据。"
          steps={workflowSteps}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="在招岗位"
          value={String(overview.openJobs)}
          unit="个"
          hint={`当前账号共有 ${overview.totalJobs} 个岗位，含已关闭岗位`}
          icon={BriefcaseIcon}
          tone="blue"
        />
        <StatCard
          label="候选人"
          value={String(overview.candidates)}
          unit="人"
          hint={`其中 ${overview.favorites} 人已收藏`}
          icon={UsersIcon}
          tone="cyan"
        />
        <StatCard
          label="已有 AI 深析"
          value={String(overview.analyzedCandidates)}
          unit="人"
          hint="深度分析报告已保存到数据库"
          icon={SparklesIcon}
          tone="emerald"
        />
        <StatCard
          label="匹配记录"
          value={String(overview.matches)}
          unit="条"
          hint={
            overview.averageMatch === null
              ? "暂无匹配平均分"
              : `当前平均匹配分 ${Math.round(overview.averageMatch)} 分（服务端规则计算）`
          }
          icon={TargetIcon}
          tone="amber"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel className="flex h-full flex-col p-5 sm:p-6 xl:col-span-7">
          <PanelHeader
            title="近期候选人"
            description="当前账号最新进入人才库的候选人"
            action={
              <TextLink href="/recruiters/candidates">管理候选人</TextLink>
            }
          />
          {recentCandidates.length > 0 ? (
            <div className="mt-2 flex-1 divide-y divide-slate-100">
              {recentCandidates.map((candidate) => (
                <Link
                  key={candidate.id}
                  href={`/recruiters/candidates/${candidate.id}`}
                  className="group flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  <Avatar
                    initials={Array.from(candidate.name)[0] ?? "候"}
                    tone={candidate.isFavorite ? "navy" : "blue"}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-navy-950">
                        {candidate.name}
                      </p>
                      <StatusBadge tone={stageTones[candidate.stage]}>
                        {candidateStageLabel(candidate.stage)}
                      </StatusBadge>
                      {candidate.hasDeepAnalysis ? (
                        <StatusBadge tone="blue">AI 已分析</StatusBadge>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {[candidate.roleTitle, candidate.currentCompany]
                        .filter(Boolean)
                        .join(" · ") || "职位与公司待核实"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    {candidate.latestMatchScore !== null ? (
                      <p className="text-base font-bold leading-none text-blue-700">
                        {candidate.latestMatchScore}
                        <span className="text-[10px] font-medium text-slate-500">
                          {" "}
                          分
                        </span>
                      </p>
                    ) : (
                      <span className="text-[10px] text-slate-500">暂无匹配</span>
                    )}
                    <p className="mt-1 text-[10px] text-slate-500">最近匹配</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-10 text-center">
              <InboxIcon className="h-7 w-7 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-navy-950">
                还没有候选人
              </p>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                上传并解析第一份简历后，候选人和 AI 深析会出现在这里。
              </p>
              <Link
                href="/recruiters/resume-parser"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                上传简历
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </Panel>

        <Panel className="flex h-full flex-col p-5 sm:p-6 xl:col-span-5">
          <PanelHeader
            title="最近匹配"
            description="已保存的人岗匹配结论与分数"
            action={
              <TextLink href="/recruiters/matching">管理匹配记录</TextLink>
            }
          />
          {matches.length > 0 ? (
            <div className="mt-2 flex-1 divide-y divide-slate-100">
              {matches.map((match) => (
                <Link
                  key={match.id}
                  href={`/recruiters/matching?candidateId=${match.candidateId}&jobId=${match.jobId}`}
                  className="group flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                    <TargetIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-navy-950 group-hover:text-blue-700">
                      {match.candidateName} × {match.jobTitle}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {formatDate(match.createdAt)} · {match.model}
                    </p>
                  </div>
                  <span className="shrink-0 text-lg font-bold text-blue-700">
                    {match.overallScore}
                    <span className="text-[10px] font-medium text-slate-500">
                      {" "}
                      分
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-10 text-center">
              <TargetIcon className="h-7 w-7 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-navy-950">
                还没有匹配记录
              </p>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                至少需要一位候选人和一个已完成 JD 分析的岗位。
              </p>
              <Link
                href="/recruiters/matching"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                前往人岗匹配
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </Panel>
      </div>

      <Panel className="mt-5 p-5 sm:p-6">
        <PanelHeader
          title="工作流"
          description="每一步都使用当前账号的数据与真实服务端能力"
          action={<StatusBadge tone="blue">数据按账号隔离</StatusBadge>}
        />
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {workflowLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-2xl border border-slate-100 bg-[#fbfdff] p-4 transition-colors hover:border-blue-200 hover:bg-blue-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-blue-700 ring-1 ring-slate-200">
                  <Icon className="h-4 w-4" />
                </span>
                <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-navy-950 group-hover:text-blue-700">
                  {item.title}
                  <ArrowRightIcon className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </p>
                <p className="mt-1.5 text-xs leading-5 text-slate-500">
                  {item.description}
                </p>
              </Link>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
          <span>
            当前账号：{user.name}
            {user.company ? ` · ${user.company}` : ""}
          </span>
          <span>{jobs.length} 个已保存岗位 · {candidates.length} 位候选人</span>
        </div>
      </Panel>
    </>
  );
}
