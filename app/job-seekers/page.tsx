import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRightIcon,
  FileSearchIcon,
  FileTextIcon,
  MapPinIcon,
  MicIcon,
  SparklesIcon,
  TargetIcon,
} from "@/components/icons";
import {
  ButtonLink,
  PageIntro,
  Panel,
  PanelHeader,
  ProgressRing,
  StatCard,
  StatusBadge,
  TextLink,
} from "@/components/workbench/ui";
import { WorkflowChecklist } from "@/components/workbench/workflow-checklist";
import { getSeekerOverview } from "@/lib/server/dashboard-data";
import { listInterviewSessions } from "@/lib/server/interview-data";
import { requirePageUser } from "@/lib/server/page-auth";
import {
  listSeekerMatches,
  listSeekerResumes,
} from "@/lib/server/seeker-data";

export const metadata: Metadata = {
  title: "工作台",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

const tools = [
  {
    href: "/job-seekers/resume-analysis",
    title: "AI 简历诊断",
    description: "先看职业画像、经历、优势、风险与面试准备重点，判断下一步怎么改。",
    icon: FileSearchIcon,
    tone: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  },
  {
    href: "/job-seekers/resume-optimizer",
    title: "AI 简历优化",
    description: "诊断表达问题，获得逐段修改前后对比，不虚构经历和数字。",
    icon: SparklesIcon,
    tone: "bg-blue-50 text-blue-700 ring-blue-100",
  },
  {
    href: "/job-seekers/jobs",
    title: "AI 岗位匹配",
    description: "输入目标岗位，按固定规则与逐条证据计算匹配分。",
    icon: TargetIcon,
    tone: "bg-cyan-50 text-cyan-700 ring-cyan-100",
  },
  {
    href: "/job-seekers/interview",
    title: "AI 模拟面试",
    description: "基于目标岗位和真实简历逐题练习，获得回答分析与总结。",
    icon: MicIcon,
    tone: "bg-navy-950 text-cyan-300 ring-navy-900",
  },
];

export default async function JobSeekerDashboardPage() {
  const user = await requirePageUser("seeker");
  const [overview, resumes, matches, interviews] = await Promise.all([
    getSeekerOverview(user.id),
    listSeekerResumes(user.id),
    listSeekerMatches(user.id, 3),
    listInterviewSessions(user.id, 3),
  ]);
  const latestResume = resumes[0] ?? null;
  const latestCompleted = interviews.find(
    (item) => item.status === "completed" && item.summary,
  );
  const resumeQuery = latestResume ? `?resumeId=${latestResume.id}` : "";
  const workflowSteps = [
    {
      title: "上传并解析简历",
      description: "上传 PDF 或 DOCX，系统提取真实文字并保存到当前账号。",
      done: overview.resumes > 0,
      href: "/job-seekers/resume",
      actionLabel: "上传简历",
    },
    {
      title: "AI 简历诊断",
      description: "看清优势、风险、经历证据与面试准备重点。",
      done: overview.deepAnalyses > 0,
      locked: !latestResume,
      href: latestResume
        ? `/job-seekers/resume-analysis${resumeQuery}`
        : undefined,
      actionLabel: "开始诊断",
    },
    {
      title: "目标岗位匹配",
      description: "粘贴真实岗位描述，查看匹配分、证据和差距。",
      done: overview.matches > 0,
      locked: !latestResume,
      href: latestResume
        ? `/job-seekers/jobs${resumeQuery}`
        : undefined,
      actionLabel: "开始匹配",
    },
    {
      title: "优化简历表达",
      description: "根据真实经历获得逐段修改前后对比，不编造数字。",
      done: overview.optimizations > 0,
      locked: !latestResume,
      href: latestResume
        ? `/job-seekers/resume-optimizer${resumeQuery}`
        : undefined,
      actionLabel: "开始优化",
    },
    {
      title: "模拟面试练习",
      description: "按目标岗位练习 5 道文字题，获得逐题反馈与总结。",
      done: overview.completedInterviews > 0,
      locked: !latestResume,
      href: latestResume
        ? `/job-seekers/interview${resumeQuery}`
        : undefined,
      actionLabel: "开始模拟",
    },
  ];

  return (
    <>
      <PageIntro
        eyebrow="工作台"
        title="求职工作台"
        description="把简历、目标岗位和面试练习连接起来。所有简历、匹配记录与模拟面试保存在当前账号，不展示模拟岗位或虚假匹配分。"
        actions={
          <>
            <ButtonLink
              href={
                latestResume
                  ? `/job-seekers/resume-analysis${resumeQuery}`
                  : "/job-seekers/resume"
              }
              icon={
                latestResume ? (
                  <FileSearchIcon className="h-4 w-4" />
                ) : (
                  <FileTextIcon className="h-4 w-4" />
                )
              }
            >
              {latestResume ? "开始 AI 简历诊断" : "上传第一份简历"}
            </ButtonLink>
            <ButtonLink
              href={
                latestResume
                  ? `/job-seekers/jobs${resumeQuery}`
                  : "/job-seekers/resume"
              }
              variant="secondary"
            >
              {latestResume ? "开始岗位匹配" : "打开简历中心"}
            </ButtonLink>
          </>
        }
      />

      <div className="mt-6">
        <WorkflowChecklist
          title="开始使用：完成一次完整求职准备"
          description="每一步的完成状态来自当前账号真实记录。没有简历时先完成上传，其余步骤会自动解锁。"
          steps={workflowSteps}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          label="已保存简历"
          value={String(overview.resumes)}
          unit="份"
          hint={
            latestResume
              ? `最近上传：${latestResume.fileName}`
              : "上传 PDF 或 DOCX 简历后可用于 AI 功能"
          }
          icon={FileTextIcon}
          tone="blue"
        />
        <StatCard
          label="岗位匹配记录"
          value={String(overview.matches)}
          unit="条"
          hint={
            matches[0]
              ? `最近：${matches[0].targetTitle} · ${matches[0].overallScore} 分`
              : "输入目标岗位后生成有证据的匹配结果"
          }
          icon={TargetIcon}
          tone="cyan"
        />
        <StatCard
          label="模拟面试"
          value={String(overview.interviews)}
          unit="次"
          hint={
            overview.latestInterviewScore !== null
              ? `已完成 ${overview.completedInterviews} 次，最近一次 ${overview.latestInterviewScore} 分`
              : "完成 5 道题后可生成综合总结"
          }
          icon={MicIcon}
          tone="navy"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel className="flex h-full flex-col p-5 sm:p-6 xl:col-span-7">
          <PanelHeader
            title="我的简历"
            description="最近上传并保存的求职材料"
            action={<TextLink href="/job-seekers/resume">管理简历</TextLink>}
          />
          {latestResume ? (
            <div className="mt-5 flex-1 rounded-2xl border border-blue-100/80 bg-gradient-to-br from-[#f4f8ff] via-white to-white p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-lg font-semibold text-white shadow-sm">
                    {Array.from(latestResume.name)[0] ?? "简"}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-semibold tracking-tight text-navy-950">
                      {latestResume.name}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {latestResume.headline || "职位方向未识别"} ·{" "}
                      {latestResume.yearsLabel || "年限待核实"}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                      <FileTextIcon className="h-3.5 w-3.5" />
                      {latestResume.fileName}
                      <span
                        aria-hidden="true"
                        className="h-1 w-1 rounded-full bg-slate-300"
                      />
                      {formatDate(latestResume.createdAt)}
                    </p>
                  </div>
                </div>
                <StatusBadge tone="emerald">
                  {latestResume.fileType.toUpperCase()}
                </StatusBadge>
              </div>
              {latestResume.skills.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {latestResume.skills.slice(0, 8).map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <Link
                  href={`/job-seekers/resume-optimizer?resumeId=${latestResume.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-navy-950 px-3.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-blue-900"
                >
                  <SparklesIcon className="h-3.5 w-3.5" />
                  AI 优化
                </Link>
                <Link
                  href={`/job-seekers/jobs?resumeId=${latestResume.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700"
                >
                  <TargetIcon className="h-3.5 w-3.5" />
                  匹配岗位
                </Link>
                <Link
                  href={`/job-seekers/interview?resumeId=${latestResume.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700"
                >
                  <MicIcon className="h-3.5 w-3.5" />
                  模拟面试
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-10 text-center">
              <FileTextIcon className="h-7 w-7 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-navy-950">
                还没有已保存的简历
              </p>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                上传 PDF 或 DOCX 简历，解析后即可使用 AI 优化、岗位匹配和模拟面试。
              </p>
              <Link
                href="/job-seekers/resume"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                前往上传
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </Panel>

        <Panel className="flex h-full flex-col p-5 sm:p-6 xl:col-span-5">
          <PanelHeader
            title="最近岗位匹配"
            description="已保存的目标岗位匹配结果"
            action={<TextLink href="/job-seekers/jobs">管理匹配记录</TextLink>}
          />
          {matches.length > 0 ? (
            <div className="mt-2 flex-1 divide-y divide-slate-100">
              {matches.map((match) => (
                <Link
                  key={match.id}
                  href={`/job-seekers/jobs?resumeId=${match.resumeId}`}
                  className="group flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-navy-950 group-hover:text-blue-700">
                      {match.targetTitle}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {formatDate(match.createdAt)} · {match.model}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 ring-1 ring-blue-100">
                    {match.overallScore} 分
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
                输入目标岗位描述，获取优势、差距和待核实事项。
              </p>
              <Link
                href="/job-seekers/jobs"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                开始匹配
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel className="p-5 sm:p-6 xl:col-span-8">
          <PanelHeader
            title="AI 求职工具"
            description="使用当前账号真实简历和目标岗位，不展示模拟结果"
            action={<StatusBadge tone="blue">DeepSeek 服务端</StatusBadge>}
          />
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {tools.map((tool) => {
              const Icon = tool.icon;
              const href = latestResume
                ? `${tool.href}${resumeQuery}`
                : "/job-seekers/resume";
              return (
                <Link
                  key={tool.href}
                  href={href}
                  className="group rounded-2xl border border-slate-100 bg-[#fbfdff] p-4 transition-colors hover:border-blue-200 hover:bg-blue-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <span
                    className={`grid h-10 w-10 place-items-center rounded-xl ring-1 ${tool.tone}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-navy-950 group-hover:text-blue-700">
                    {tool.title}
                    <ArrowRightIcon className="h-3.5 w-3.5 text-slate-300" />
                  </p>
                  <p className="mt-1.5 text-xs leading-5 text-slate-500">
                    {tool.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6 xl:col-span-4">
          <PanelHeader
            title="最近模拟面试"
            description="已完成或进行中的练习"
            action={<TextLink href="/job-seekers/interview">管理面试记录</TextLink>}
          />
          {latestCompleted ? (
            <Link
              href="/job-seekers/interview"
              className="mt-4 flex items-center gap-4 rounded-2xl border border-blue-100 bg-blue-50/40 p-4 transition-colors hover:border-blue-200"
            >
              <ProgressRing
                value={latestCompleted.overallScore ?? 0}
                size="md"
                tone="blue"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-navy-950">
                  {latestCompleted.targetRole}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  5 道题 · {formatDate(latestCompleted.updatedAt)}
                </p>
                <p className="mt-1 text-[11px] text-blue-700">
                  查看反馈与练习总结
                </p>
              </div>
            </Link>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
              还没有已完成的模拟面试。点击“AI 模拟面试”开始第一场练习。
            </div>
          )}
          <div className="mt-4 rounded-2xl border border-slate-100 bg-[#fbfdff] p-4 text-[11px] leading-5 text-slate-500">
            <p className="flex items-center gap-1.5 font-semibold text-slate-600">
              <MapPinIcon className="h-3.5 w-3.5" />
              账号隔离
            </p>
            <p className="mt-1.5">
              简历、匹配和面试记录只属于 {user.name}
              ，其他账号无法读取或使用。
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}
