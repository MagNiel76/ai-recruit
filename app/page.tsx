import type { ComponentType, SVGProps } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  ChartBarIcon,
  CheckIcon,
  CompassIcon,
  CursorClickIcon,
  FileSearchIcon,
  FileTextIcon,
  LayersIcon,
  LightbulbIcon,
  MicIcon,
  SparklesIcon,
  TargetIcon,
  UsersIcon,
} from "@/components/icons";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { FirstPartyEvent } from "@/components/analytics/first-party-event";
import { getCurrentUser } from "@/lib/server/auth";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

type Feature = {
  number: string;
  title: string;
  description: string;
  points: string[];
  icon: IconComponent;
};

type Advantage = {
  number: string;
  title: string;
  description: string;
  icon: IconComponent;
};

const seekerFeatures: Feature[] = [
  {
    number: "01",
    title: "AI 简历优化",
    description:
      "在保持事实真实的前提下，让每一段经历更有结构、更有重点、更容易被招聘方理解。",
    icon: FileTextIcon,
    points: [
      "诊断空泛、重复与逻辑不清的表达问题",
      "优化工作经历与项目经历的表达",
      "提供修改前后对比，不编造经历或数字",
    ],
  },
  {
    number: "02",
    title: "AI 岗位匹配",
    description:
      "输入真实目标岗位描述，逐项比较你的简历证据，看清匹配优势、能力差距和待核实信息。",
    icon: TargetIcon,
    points: [
      "按固定维度权重与证据状态计算匹配分",
      "区分匹配、部分匹配、能力差距与待核实",
      "每条判断都保留岗位与简历原文依据",
    ],
  },
  {
    number: "03",
    title: "AI 面试模拟",
    description:
      "在贴近目标岗位要求的 5 道文字问答中练习表达，逐题获得反馈与总结。",
    icon: MicIcon,
    points: [
      "根据目标岗位与简历生成 5 道针对性问题",
      "逐题分析回答相关性、逻辑和具体性",
      "生成五维面试总结与可执行练习计划",
    ],
  },
];

const recruiterFeatures: Feature[] = [
  {
    number: "01",
    title: "简历解析与 AI 深度分析",
    description:
      "从 PDF、DOCX 提取真实文字并保存为候选人档案，再由 DeepSeek 生成带简历原文证据的深度分析。",
    icon: FileSearchIcon,
    points: [
      "分析基础画像、工作、教育、项目与核心技能",
      "提炼优势、风险与 5 个针对性面试问题",
      "自动核对证据并标记无法确认的信息",
    ],
  },
  {
    number: "02",
    title: "人岗匹配",
    description:
      "把岗位要求与候选人能力放在同一套透明规则下比较，让匹配程度与差距都有据可查。",
    icon: UsersIcon,
    points: [
      "按五维固定权重计算综合匹配分",
      "逐条展示 JD 与简历双侧原文证据",
      "保留匹配优势和需要核实的差距",
    ],
  },
  {
    number: "03",
    title: "JD 画像与候选人管理",
    description:
      "把岗位职责、任职要求、必备技能和加分条件整理成结构化画像，并集中管理候选人、AI 分析与匹配记录。",
    icon: ChartBarIcon,
    points: [
      "识别模糊、不合理或潜在不公平的招聘要求",
      "管理候选人、简历、AI 深析、收藏与阶段",
      "每个账号只访问自己的简历、岗位与匹配数据",
    ],
  },
];

const advantages: Advantage[] = [
  {
    number: "01",
    title: "双端视角",
    description:
      "帮助求职者看清如何展示真实能力，也帮助招聘方看清如何在岗位需求下评估证据。",
    icon: LayersIcon,
  },
  {
    number: "02",
    title: "结果可解释",
    description:
      "简历建议、岗位匹配与 AI 分析都尽量说明依据，让你知道“为什么适合”，而不只是一个分数。",
    icon: LightbulbIcon,
  },
  {
    number: "03",
    title: "全流程陪伴",
    description:
      "从简历优化、岗位匹配到面试准备，从简历解析到候选人分析，覆盖求职招聘的关键决策节点。",
    icon: CompassIcon,
  },
  {
    number: "04",
    title: "专注体验",
    description:
      "清晰的视觉层级、自然的中文表达与克制的交互设计，减少学习成本，让技术真正服务于你的目标。",
    icon: CursorClickIcon,
  },
];

export default async function HomePage() {
  const user = await getCurrentUser();
  const workspaceHref =
    user?.role === "recruiter" ? "/recruiters" : "/job-seekers";

  return (
    <>
      <FirstPartyEvent eventName="page_view_home" />
      <SiteHeader user={user} />
      <main
        id="main-content"
        tabIndex={-1}
        className="overflow-x-clip outline-none"
      >
        <HeroSection
          authenticated={Boolean(user)}
          workspaceHref={workspaceHref}
        />
        <CapabilityStrip />
        <JobSeekersSection />
        <RecruitersSection />
        <AdvantagesSection />
        <CallToActionSection />
      </main>
      <SiteFooter />
    </>
  );
}

function HeroSection({
  authenticated,
  workspaceHref,
}: {
  authenticated: boolean;
  workspaceHref: string;
}) {
  return (
    <section
      id="home"
      aria-labelledby="hero-title"
      className="relative isolate scroll-mt-[72px] overflow-hidden bg-[#f8fbff]"
    >
      <div
        aria-hidden="true"
        className="hero-grid pointer-events-none absolute inset-0 -z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-36 -z-10 h-[34rem] w-[34rem] rounded-full bg-gradient-to-br from-blue-200/60 via-sky-100/50 to-transparent blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-28 -z-10 h-80 w-80 rounded-full bg-cyan-100/40 blur-3xl"
      />

      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 sm:pb-24 sm:pt-20 lg:grid-cols-[1.04fr_0.96fr] lg:gap-10 lg:px-10 lg:pb-28 lg:pt-24">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/80 px-4 py-1.5 text-xs font-medium tracking-wide text-blue-700 shadow-sm shadow-blue-900/5 backdrop-blur">
            <SparklesIcon className="h-3.5 w-3.5" />
            AI 辅助 · 让求职与招聘准备更有依据
          </p>

          <h1
            id="hero-title"
            className="mt-6 text-[2rem] font-bold leading-[1.2] tracking-[-0.03em] text-navy-950 sm:text-5xl lg:text-[3.55rem] xl:text-[3.8rem]"
          >
            让求职与招聘的判断
            <span className="block bg-gradient-to-r from-blue-700 via-blue-600 to-sky-600 bg-clip-text pb-1 text-transparent">
              更有依据，也更有方向
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-pretty text-base leading-8 text-slate-600 sm:text-[17px]">
            AI Recruit 将 AI 融入求职与招聘的关键环节。求职者可以优化简历、匹配岗位、模拟面试；招聘方可以解析简历、评估人岗匹配、洞察候选人。让每一次选择，都更有依据。
          </p>
          <p className="mt-3 max-w-xl text-xs leading-6 text-slate-500">
            当前版本是双端独立的 AI 辅助工作台，不提供公开职位广场、在线投递、双方联系或语音面试。
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href={authenticated ? workspaceHref : "/login?next=%2Fjob-seekers"}
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-navy-950 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-navy-950/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-900 hover:shadow-xl hover:shadow-blue-900/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none"
            >
              {authenticated ? "进入我的工作台" : "我是求职者"}
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </Link>
            <Link
              href={authenticated ? "/account" : "/login?next=%2Frecruiters"}
              className="group inline-flex items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-navy-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none"
            >
              {authenticated ? "账号与资料" : "我是招聘方"}
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-sm text-slate-600">
            <span className="inline-flex items-center gap-2">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-blue-100 text-blue-700">
                <CheckIcon className="h-3 w-3" strokeWidth={2.4} />
              </span>
              更清晰地展示能力
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-blue-100 text-blue-700">
                <CheckIcon className="h-3 w-3" strokeWidth={2.4} />
              </span>
              更高效地识别人才
            </span>
          </div>
        </div>

        <HeroWorkspace />
      </div>
    </section>
  );
}

function HeroWorkspace() {
  const skills = ["用户研究", "设计系统", "B 端产品"];
  const highlights = ["5 年产品设计相关经验", "主导 3 个从 0 到 1 的项目"];

  return (
    <div className="relative mx-auto w-full max-w-[34rem] lg:max-w-none">
      <div
        aria-hidden="true"
        className="absolute -inset-5 -z-10 rounded-[2.75rem] bg-gradient-to-br from-blue-200/60 via-white/40 to-cyan-100/70 blur-2xl"
      />

      <div
        role="img"
        aria-label="AI Recruit 匹配工作台界面示意：候选人林晓与高级产品设计师岗位的匹配分为 92 分，界面同时展示技能标签、匹配依据与 AI 洞察。"
        className="relative rounded-[1.75rem] border border-white/70 bg-gradient-to-br from-navy-900 via-navy-950 to-[#071a38] p-2.5 shadow-2xl shadow-blue-950/25 sm:rounded-[2rem] sm:p-4"
      >
        <div className="relative overflow-hidden rounded-[1.35rem] border border-white/10 bg-gradient-to-br from-navy-900 via-navy-950 to-navy-900 p-3 sm:rounded-[1.55rem] sm:p-5">
          <div
            aria-hidden="true"
            className="navy-grid pointer-events-none absolute inset-0 opacity-60"
          />

          <div className="relative">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/10 text-cyan-200 ring-1 ring-white/10">
                  <SparklesIcon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-white sm:text-sm">
                    AI 匹配工作台
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400 sm:text-[11px]">
                    基于证据的匹配分析（界面示意）
                  </p>
                </div>
              </div>
              <span className="hidden rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-medium tracking-wide text-slate-300 sm:inline-flex">
                界面示意
              </span>
            </div>

            <div className="relative mt-4 rounded-[1.2rem] bg-white p-3.5 shadow-xl shadow-navy-950/25 sm:mt-5 sm:rounded-[1.35rem] sm:p-5">
              <div className="flex items-start justify-between gap-2.5 sm:gap-4">
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-sm font-semibold text-white shadow-md shadow-blue-500/20 sm:h-12 sm:w-12 sm:rounded-2xl sm:text-base">
                    林
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-950 sm:text-base">
                      林晓
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-slate-500 sm:text-xs">
                      产品设计师 · 5 年经验
                    </p>
                  </div>
                </div>

                <div className="relative grid h-16 w-16 shrink-0 place-items-center sm:h-[4.35rem] sm:w-[4.35rem]">
                  <svg
                    viewBox="0 0 80 80"
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full -rotate-90"
                  >
                    <circle
                      cx="40"
                      cy="40"
                      r="33"
                      fill="none"
                      stroke="#e8eff9"
                      strokeWidth="7"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r="33"
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray="207.35"
                      strokeDashoffset="16.59"
                    />
                  </svg>
                  <div className="text-center">
                    <p className="text-base font-bold leading-none tracking-tight text-navy-950 sm:text-lg">
                      92
                      <span className="text-[10px] font-semibold sm:text-xs">
                        分
                      </span>
                    </p>
                    <p className="mt-1 text-[9px] font-medium text-slate-500">
                      匹配分
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-blue-100 bg-blue-50/70 px-3 py-2.5 sm:px-3.5 sm:py-3">
                <span className="text-[10px] font-medium text-blue-600 sm:text-[11px]">
                  目标岗位
                </span>
                <span
                  aria-hidden="true"
                  className="h-3 w-px bg-blue-200"
                />
                <span className="text-xs font-semibold text-navy-950 sm:text-sm">
                  高级产品设计师
                </span>
                <span className="text-[10px] text-slate-500 sm:text-xs">
                  · 上海
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5 sm:gap-2">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-medium text-slate-600 sm:px-3 sm:text-[11px]"
                  >
                    {skill}
                  </span>
                ))}
              </div>

              <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
                {highlights.map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-2.5 text-[11px] text-slate-600 sm:text-xs"
                  >
                    <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                      <CheckIcon className="h-2.5 w-2.5" strokeWidth={2.6} />
                    </span>
                    {item}
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-2xl bg-gradient-to-br from-navy-950 to-blue-900 p-3 text-white sm:p-3.5">
                <div className="flex items-center gap-2 text-[10px] font-medium text-cyan-200 sm:text-[11px]">
                  <SparklesIcon className="h-3.5 w-3.5" />
                  AI 洞察
                </div>
                <p className="mt-2 text-[11px] leading-5 text-blue-50/90 sm:text-xs">
                  能力与岗位要求高度契合，建议重点考察跨团队协作与复杂项目推进经验。
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 px-1">
              <p className="text-[10px] text-slate-400 sm:text-[11px]">
                从简历到面试，每一步都有清晰依据
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
                <span className="h-1.5 w-5 rounded-full bg-white/20" />
                <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute -right-1.5 -top-5 z-10 flex items-center gap-2 rounded-2xl border border-white bg-white/95 px-3 py-2.5 shadow-xl shadow-blue-950/10 backdrop-blur sm:-right-4 sm:-top-6 sm:gap-2.5 sm:px-3.5 sm:py-3"
      >
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-blue-50 text-blue-600 sm:h-9 sm:w-9">
          <FileTextIcon className="h-4 w-4" />
        </span>
        <div>
          <p className="text-[11px] font-semibold text-navy-950 sm:text-xs">
            简历优化
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">亮点更突出</p>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute -bottom-7 left-0 z-10 flex items-center gap-2 rounded-2xl border border-white bg-white/95 px-3 py-2.5 shadow-xl shadow-blue-950/10 backdrop-blur sm:-bottom-7 sm:-left-4 sm:px-3.5 sm:py-3"
      >
        <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.3} />
        </span>
        <p className="text-[11px] font-semibold text-navy-950 sm:text-xs">
          匹配依据清晰可见
        </p>
      </div>
    </div>
  );
}

function CapabilityStrip() {
  const facts = [
    {
      value: "2",
      unit: "类用户",
      title: "双端协同",
      description: "求职者与招聘方",
    },
    {
      value: "6",
      unit: "大场景",
      title: "关键环节",
      description: "从简历到面试决策",
    },
    {
      value: "1",
      unit: "个平台",
      title: "双端独立",
      description: "双端数据各自归属",
    },
  ];

  return (
    <section
      aria-label="平台能力概览"
      className="border-y border-slate-200/80 bg-white"
    >
      <div className="mx-auto grid max-w-7xl divide-y divide-slate-200/80 px-5 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-8 lg:px-10">
        {facts.map((fact) => (
          <div
            key={fact.title}
            className="flex flex-col items-center justify-center gap-2 py-6 text-center sm:py-7 lg:flex-row lg:gap-4 lg:py-8 lg:text-left"
          >
            <p className="flex items-baseline whitespace-nowrap text-navy-950">
              <span className="text-3xl font-semibold tracking-tight">
                {fact.value}
              </span>
              <span className="ml-1 text-xs font-medium text-slate-500">
                {fact.unit}
              </span>
            </p>
            <span
              aria-hidden="true"
              className="hidden h-8 w-px bg-slate-200 lg:block"
            />
            <p className="text-sm leading-6 text-slate-600">
              <span className="block font-semibold text-navy-900">
                {fact.title}
              </span>
              {fact.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function JobSeekersSection() {
  return (
    <section
      id="job-seekers"
      aria-labelledby="job-seekers-title"
      className="scroll-mt-[72px] bg-white py-20 sm:py-24 lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2.5 text-xs font-semibold tracking-[0.16em] text-blue-700">
            <span
              aria-hidden="true"
              className="h-1.5 w-6 rounded-full bg-blue-600"
            />
            求职者 · FOR JOB SEEKERS
          </p>
          <h2
            id="job-seekers-title"
            className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.03em] text-navy-950 sm:text-4xl lg:text-[2.65rem]"
          >
            把时间花在<span className="text-blue-700">更合适的机会</span>上
          </h2>
          <p className="mt-5 text-base leading-8 text-slate-600">
            从第一版简历到最后一轮面试，AI Recruit
            帮你把能力表达清楚，把机会看得更明白。
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-3 lg:gap-6">
          {seekerFeatures.map((feature) => {
            const Icon = feature.icon;

            return (
              <article
                key={feature.title}
                className="group relative h-full overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_20px_60px_-40px_rgba(6,22,46,0.35)] transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-[0_28px_70px_-38px_rgba(13,79,181,0.35)] motion-reduce:transform-none motion-reduce:transition-none sm:p-7"
              >
                <div
                  aria-hidden="true"
                  className="absolute -right-14 -top-14 h-36 w-36 rounded-full bg-blue-50/80 transition-colors duration-300 group-hover:bg-blue-100/70 motion-reduce:transition-none"
                />

                <div className="relative flex h-full flex-col">
                  <div className="flex items-center justify-between">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy-950 text-white shadow-lg shadow-navy-950/15">
                      <Icon className="h-[1.35rem] w-[1.35rem]" />
                    </span>
                    <span className="font-mono text-xs font-semibold tracking-[0.22em] text-slate-300">
                      {feature.number}
                    </span>
                  </div>

                  <h3 className="mt-6 text-xl font-semibold tracking-tight text-navy-950">
                    {feature.title}
                  </h3>
                  <p className="mt-3 text-[15px] leading-7 text-slate-600">
                    {feature.description}
                  </p>

                  <ul className="mt-6 flex-1 space-y-2.5 border-t border-slate-100 pt-5">
                    {feature.points.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 text-sm leading-6 text-slate-600"
                      >
                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                          <CheckIcon
                            className="h-3 w-3"
                            strokeWidth={2.4}
                          />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function RecruitersSection() {
  return (
    <section
      id="recruiters"
      aria-labelledby="recruiters-title"
      className="relative scroll-mt-[72px] overflow-hidden bg-navy-950 py-20 text-white sm:py-24 lg:py-28"
    >
      <div
        aria-hidden="true"
        className="navy-grid pointer-events-none absolute inset-0 opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-0 h-[30rem] w-[30rem] rounded-full bg-blue-600/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 bottom-0 h-[26rem] w-[26rem] rounded-full bg-cyan-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent"
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 py-1.5 text-xs font-medium tracking-[0.12em] text-cyan-200">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-cyan-300"
            />
            招聘方 · FOR RECRUITERS
          </p>
          <h2
            id="recruiters-title"
            className="mt-5 text-3xl font-semibold leading-tight tracking-[-0.03em] text-white sm:text-4xl lg:text-[2.65rem]"
          >
            让合适的人，
            <span className="text-cyan-300">不再被错过</span>
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-slate-300">
            从海量简历中快速找到重点，用更清晰的依据评估候选人，把时间留给真正重要的沟通与判断。
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-3 lg:gap-6">
          {recruiterFeatures.map((feature) => {
            const Icon = feature.icon;

            return (
              <article
                key={feature.title}
                className="group relative h-full overflow-hidden rounded-3xl border border-white/10 bg-white/[0.045] p-6 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-cyan-300/25 hover:bg-white/[0.07] motion-reduce:transform-none motion-reduce:transition-none sm:p-7"
              >
                <div
                  aria-hidden="true"
                  className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-blue-500/10 blur-2xl transition-colors duration-300 group-hover:bg-cyan-400/15 motion-reduce:transition-none"
                />

                <div className="relative flex h-full flex-col">
                  <div className="flex items-center justify-between">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/[0.08] text-cyan-300 ring-1 ring-white/10">
                      <Icon className="h-[1.35rem] w-[1.35rem]" />
                    </span>
                    <span className="font-mono text-xs font-semibold tracking-[0.22em] text-white/25">
                      {feature.number}
                    </span>
                  </div>

                  <h3 className="mt-6 text-xl font-semibold tracking-tight text-white">
                    {feature.title}
                  </h3>
                  <p className="mt-3 text-[15px] leading-7 text-slate-300">
                    {feature.description}
                  </p>

                  <ul className="mt-6 flex-1 space-y-2.5 border-t border-white/10 pt-5">
                    {feature.points.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 text-sm leading-6 text-slate-300"
                      >
                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-300/10">
                          <CheckIcon
                            className="h-3 w-3"
                            strokeWidth={2.4}
                          />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function AdvantagesSection() {
  return (
    <section
      id="advantages"
      aria-labelledby="advantages-title"
      className="relative scroll-mt-[72px] overflow-hidden bg-[#f7faff] py-20 sm:py-24 lg:py-28"
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-200 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-24 h-72 w-72 rounded-full bg-blue-100/50 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-14 xl:gap-20">
          <div>
            <p className="flex items-center gap-2.5 text-xs font-semibold tracking-[0.16em] text-blue-700">
              <span
                aria-hidden="true"
                className="h-1.5 w-6 rounded-full bg-blue-600"
              />
              产品优势 · WHY AI RECRUIT
            </p>
            <h2
              id="advantages-title"
              className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.03em] text-navy-950 sm:text-4xl lg:text-[2.65rem]"
            >
              不止更智能，
              <span className="block text-blue-700">也更懂每一次判断</span>
            </h2>
            <p className="mt-5 text-base leading-8 text-slate-600">
              AI
              的价值不只是更快地处理信息，更是帮助求职者与招聘方看清彼此、理解匹配，并做出更从容的决定。
            </p>

            <div className="mt-8 rounded-2xl border border-blue-100 bg-white/80 p-5 shadow-sm backdrop-blur sm:p-6">
              <div className="flex gap-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-600/20">
                  <SparklesIcon className="h-[1.125rem] w-[1.125rem]" />
                </span>
                <div>
                  <p className="text-sm font-semibold leading-6 text-navy-950">
                    AI 提供参考，决定权始终在你手中。
                  </p>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">
                    每一条建议都服务于人的判断，而不是替代人的判断。
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {advantages.map((advantage, index) => {
              const Icon = advantage.icon;
              const isFeatured = index === 0;

              return (
                <article
                  key={advantage.title}
                  className={`relative h-full overflow-hidden rounded-3xl p-6 transition-all duration-300 hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none sm:p-7 ${
                    isFeatured
                      ? "bg-navy-950 text-white shadow-xl shadow-navy-950/15"
                      : "border border-slate-200/90 bg-white shadow-[0_20px_60px_-45px_rgba(6,22,46,0.35)] hover:border-blue-200"
                  }`}
                >
                  {isFeatured ? (
                    <div
                      aria-hidden="true"
                      className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-blue-500/20 blur-2xl"
                    />
                  ) : null}

                  <div className="relative flex h-full flex-col">
                    <div className="flex items-center justify-between">
                      <span
                        className={`grid h-11 w-11 place-items-center rounded-2xl ${
                          isFeatured
                            ? "bg-white/10 text-cyan-300 ring-1 ring-white/10"
                            : "bg-blue-50 text-blue-700 ring-1 ring-blue-100"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tracking-[0.22em] ${
                          isFeatured ? "text-white/30" : "text-slate-300"
                        }`}
                      >
                        {advantage.number}
                      </span>
                    </div>

                    <h3
                      className={`mt-5 text-lg font-semibold ${
                        isFeatured ? "text-white" : "text-navy-950"
                      }`}
                    >
                      {advantage.title}
                    </h3>
                    <p
                      className={`mt-2.5 text-sm leading-7 ${
                        isFeatured ? "text-blue-100/85" : "text-slate-600"
                      }`}
                    >
                      {advantage.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function CallToActionSection() {
  return (
    <section
      aria-labelledby="cta-title"
      className="bg-white pb-20 pt-16 sm:pb-24 sm:pt-20"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-navy-950 via-navy-900 to-blue-800 px-6 py-12 shadow-2xl shadow-blue-950/20 sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="navy-grid pointer-events-none absolute inset-0 opacity-50"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-blue-500/25 blur-3xl"
          />

          <div className="relative mx-auto max-w-2xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 py-1.5 text-xs font-medium tracking-wide text-cyan-100">
              <SparklesIcon className="h-3.5 w-3.5" />
              从一次更有依据的准备开始
            </p>
            <h2
              id="cta-title"
              className="mt-5 text-3xl font-semibold leading-tight tracking-[-0.03em] text-white sm:text-4xl"
            >
              下一次更清晰的判断，
              <span className="block text-cyan-300">从这里开始。</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-balance text-base leading-7 text-blue-100/90">
              无论正在准备求职，还是在评估候选人，AI Recruit
              都帮助你把材料、证据和下一步整理得更清楚。
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/login?next=%2Fjob-seekers"
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-navy-950 shadow-lg shadow-navy-950/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-blue-900 motion-reduce:transform-none motion-reduce:transition-none"
              >
                我要求职
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </Link>
              <Link
                href="/login?next=%2Frecruiters"
                className="group inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-6 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-blue-900 motion-reduce:transform-none motion-reduce:transition-none"
              >
                我要招聘
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
