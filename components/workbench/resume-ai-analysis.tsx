"use client";

import { useEffect, useRef, useState } from "react";
import {
  BriefcaseIcon,
  FileTextIcon,
  LayersIcon,
  LightbulbIcon,
  MessageSquareIcon,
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
  Panel,
  StatusBadge,
  type IconComponent,
} from "@/components/workbench/ui";
import { LoadMoreButton } from "@/components/workbench/load-more-button";
import {
  RESUME_AI_ENDPOINT,
  type ResumeAiAnalysis,
  type ResumeAiAnalysisData,
  type ResumeAiCompetencyKey,
  type ResumeAiEducation,
  type ResumeAiInsight,
  type ResumeAiInterviewQuestion,
  type ResumeAiProfile,
  type ResumeAiProjectExperience,
  type ResumeAiResponse,
  type ResumeAiRisk,
  type ResumeAiStrength,
} from "@/lib/resume-ai/types";

type ResumeAiHistoryRecord = {
  id: string;
  data: ResumeAiAnalysisData;
  createdAt: string;
};

type AccentTone = "blue" | "cyan" | "emerald" | "amber";
type EvidenceTone = "blue" | "emerald" | "amber";

const accentSurfaceClasses: Record<AccentTone, string> = {
  blue: "bg-blue-50 text-blue-700 ring-blue-100",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-100",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
};

const evidenceBorderClasses: Record<EvidenceTone, string> = {
  blue: "border-blue-200",
  emerald: "border-emerald-200",
  amber: "border-amber-300",
};

const analysisDimensions: Array<{
  title: string;
  description: string;
  icon: IconComponent;
  tone: AccentTone;
}> = [
  {
    title: "候选人基本画像",
    description: "专业背景、工作年限、核心技能与职业方向",
    icon: UsersIcon,
    tone: "blue",
  },
  {
    title: "工作经历分析",
    description: "逐段梳理职责、成果与经验层级",
    icon: BriefcaseIcon,
    tone: "cyan",
  },
  {
    title: "教育经历分析",
    description: "学校、专业、学历与职业相关性",
    icon: FileTextIcon,
    tone: "blue",
  },
  {
    title: "项目经历分析",
    description: "项目角色、职责、成果与项目深度",
    icon: LayersIcon,
    tone: "cyan",
  },
  {
    title: "核心能力分析",
    description: "专业、沟通、项目管理与问题解决",
    icon: TargetIcon,
    tone: "blue",
  },
  {
    title: "候选人优势",
    description: "3–5 项优势，每项提供简历原文证据",
    icon: TrendingUpIcon,
    tone: "emerald",
  },
  {
    title: "风险与待核实项",
    description: "信息缺失、量化不足与技能描述模糊",
    icon: AlertTriangleIcon,
    tone: "amber",
  },
  {
    title: "针对性面试建议",
    description: "5 个问题，包含考察目的与追问方向",
    icon: MessageSquareIcon,
    tone: "cyan",
  },
];

const competencyMeta: Array<{
  key: ResumeAiCompetencyKey;
  label: string;
}> = [
  { key: "professional", label: "专业能力" },
  { key: "communication", label: "沟通协调能力" },
  { key: "projectManagement", label: "项目管理能力" },
  { key: "problemSolving", label: "解决问题能力" },
];

function EvidenceList({
  evidence,
  tone = "blue",
  emptyLabel = "简历中未找到可直接引用的原文。",
}: {
  evidence: string[];
  tone?: EvidenceTone;
  emptyLabel?: string;
}) {
  if (evidence.length === 0) {
    return (
      <p className="mt-3 text-[11px] leading-5 text-slate-500">
        {emptyLabel}
      </p>
    );
  }

  return (
    <div className="mt-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
        简历原文证据
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {evidence.map((quote, index) => (
          <li
            key={`${index}-${quote}`}
            className={`break-words border-l-2 pl-2.5 text-xs leading-5 text-slate-500 ${evidenceBorderClasses[tone]}`}
          >
            “{quote}”
          </li>
        ))}
      </ul>
    </div>
  );
}

function InsightBlock({
  label,
  insight,
  tone = "blue",
}: {
  label: string;
  insight: ResumeAiInsight;
  tone?: EvidenceTone;
}) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-[#fbfdff] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-navy-950">{label}</h4>
        {insight.needsVerification ? (
          <StatusBadge tone="amber">待核实</StatusBadge>
        ) : (
          <StatusBadge tone="emerald">有原文依据</StatusBadge>
        )}
      </div>
      <p className="mt-2 break-words text-sm leading-6 text-slate-600">
        {insight.assessment}
      </p>
      <EvidenceList evidence={insight.evidence} tone={tone} />
    </div>
  );
}

function ModuleHeading({
  index,
  icon: Icon,
  tone,
  title,
  description,
  countLabel,
}: {
  index: number;
  icon: IconComponent;
  tone: AccentTone;
  title: string;
  description: string;
  countLabel?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ring-1 ${accentSurfaceClasses[tone]}`}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-slate-500">
            {String(index).padStart(2, "0")}
          </p>
          <h3 className="mt-0.5 text-base font-semibold tracking-tight text-navy-950">
            {title}
          </h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {description}
          </p>
        </div>
      </div>
      {countLabel ? (
        <StatusBadge tone="slate" className="mt-0.5 shrink-0">
          {countLabel}
        </StatusBadge>
      ) : null}
    </div>
  );
}

function ProfilePanel({ profile }: { profile: ResumeAiProfile }) {
  return (
    <Panel className="p-5 sm:p-6">
      <ModuleHeading
        index={1}
        icon={UsersIcon}
        tone="blue"
        title="候选人基本画像"
        description="专业背景、工作年限、核心技能与职业发展方向"
      />
      <div className="mt-5 space-y-3">
        <InsightBlock label="综合画像" insight={profile.summary} />
        <div className="grid gap-3 md:grid-cols-2">
          <InsightBlock
            label="专业背景"
            insight={profile.professionalBackground}
          />
          <InsightBlock
            label="工作年限"
            insight={profile.yearsOfExperience}
          />
        </div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-xs font-semibold text-navy-950">
              核心技能
            </h4>
            {profile.coreSkills.length > 0 ? (
              <span className="text-[11px] text-slate-500">
                {profile.coreSkills.length} 组
              </span>
            ) : null}
          </div>
          {profile.coreSkills.length > 0 ? (
            <div className="mt-2 grid gap-3 md:grid-cols-2">
              {profile.coreSkills.map((skill, index) => (
                <InsightBlock
                  key={`${index}-${skill.assessment}`}
                  label={`技能组 ${index + 1}`}
                  insight={skill}
                />
              ))}
            </div>
          ) : (
            <div className="mt-2 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs text-slate-500">
              简历中未识别到可分析的核心技能，请对照原文核实。
            </div>
          )}
        </div>
        <InsightBlock
          label="职业发展方向"
          insight={profile.careerDirection}
        />
      </div>
    </Panel>
  );
}

function WorkExperiencePanel({
  workExperience,
}: {
  workExperience: ResumeAiAnalysis["workExperience"];
}) {
  return (
    <Panel className="p-5 sm:p-6">
      <ModuleHeading
        index={2}
        icon={BriefcaseIcon}
        tone="cyan"
        title="工作经历分析"
        description="按简历逐段分析主要职责、工作成果与经验层级"
        countLabel={`${workExperience.items.length} 段`}
      />
      <div className="mt-5 space-y-4">
        <InsightBlock
          label="整体工作经历"
          insight={workExperience.overall}
        />
        {workExperience.items.length > 0 ? (
          workExperience.items.map((item, index) => (
            <article
              key={`${item.company ?? "work"}-${index}`}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500">
                    第 {index + 1} 段工作
                  </p>
                  <h4 className="mt-1 break-words text-sm font-semibold text-navy-950">
                    {item.company ?? "公司名称未识别"}
                  </h4>
                  <p className="mt-0.5 text-xs font-medium text-blue-700">
                    {item.role ?? "职位名称未识别"}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500 ring-1 ring-slate-100">
                  {item.period ?? "时间未识别"}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                <InsightBlock
                  label="主要职责"
                  insight={item.responsibilities}
                />
                {item.achievements.length > 0 ? (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-navy-950">
                      成果分析
                    </p>
                    {item.achievements.map((achievement, achievementIndex) => (
                      <InsightBlock
                        key={`${achievementIndex}-${achievement.assessment}`}
                        label={`成果 ${achievementIndex + 1}`}
                        insight={achievement}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-3 text-xs text-slate-500">
                    简历中未识别到可单独分析的成果描述。
                  </div>
                )}
                <InsightBlock
                  label="经验层级"
                  insight={item.levelAssessment}
                />
              </div>
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
            简历中未识别到具体工作经历，AI 已在整体分析中说明信息缺失。
          </div>
        )}
      </div>
    </Panel>
  );
}

function EducationPanel({ education }: { education: ResumeAiEducation }) {
  return (
    <Panel className="p-5 sm:p-6">
      <ModuleHeading
        index={3}
        icon={FileTextIcon}
        tone="blue"
        title="教育经历分析"
        description="核对学校、专业、学历、时间，并分析与职业方向的相关性"
        countLabel={`${education.items.length} 段`}
      />
      <div className="mt-5 space-y-4">
        <InsightBlock
          label="整体教育背景"
          insight={education.overall}
        />
        {education.items.length > 0 ? (
          education.items.map((item, index) => (
            <article
              key={`${item.school ?? "education"}-${index}`}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500">
                    第 {index + 1} 段教育经历
                  </p>
                  <h4 className="mt-1 break-words text-sm font-semibold text-navy-950">
                    {item.school ?? "学校名称未识别"}
                  </h4>
                  <p className="mt-0.5 text-xs font-medium text-blue-700">
                    {[item.major, item.degree]
                      .filter(Boolean)
                      .join(" · ") || "专业与学历未识别"}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500 ring-1 ring-slate-100">
                  {item.period ?? "时间未识别"}
                </span>
              </div>
              <div className="mt-4">
                <InsightBlock
                  label="教育背景分析"
                  insight={item.analysis}
                />
              </div>
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
            简历中未识别到具体教育经历，AI 已在整体分析中说明信息缺失。
          </div>
        )}
      </div>
    </Panel>
  );
}

function ProjectExperiencePanel({
  projectExperience,
}: {
  projectExperience: ResumeAiProjectExperience;
}) {
  return (
    <Panel className="p-5 sm:p-6">
      <ModuleHeading
        index={4}
        icon={LayersIcon}
        tone="cyan"
        title="项目经历分析"
        description="按简历逐项分析项目角色、职责、成果与项目深度"
        countLabel={`${projectExperience.items.length} 项`}
      />
      <div className="mt-5 space-y-4">
        <InsightBlock
          label="整体项目经历"
          insight={projectExperience.overall}
        />
        {projectExperience.items.length > 0 ? (
          projectExperience.items.map((item, index) => (
            <article
              key={`${item.name ?? "project"}-${index}`}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500">
                    第 {index + 1} 个项目
                  </p>
                  <h4 className="mt-1 break-words text-sm font-semibold text-navy-950">
                    {item.name ?? "项目名称未识别"}
                  </h4>
                  <p className="mt-0.5 text-xs font-medium text-blue-700">
                    {item.role ?? "项目角色未识别"}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500 ring-1 ring-slate-100">
                  {item.period ?? "时间未识别"}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                <InsightBlock
                  label="项目分析"
                  insight={item.analysis}
                />
                {item.achievements.length > 0 ? (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-navy-950">
                      项目成果
                    </p>
                    {item.achievements.map(
                      (achievement, achievementIndex) => (
                        <InsightBlock
                          key={`${achievementIndex}-${achievement.assessment}`}
                          label={`项目成果 ${achievementIndex + 1}`}
                          insight={achievement}
                        />
                      ),
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-3 text-xs text-slate-500">
                    简历中未识别到可单独分析的项目成果。
                  </div>
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
            简历中未识别到具体项目经历，AI 已在整体分析中说明信息缺失。
          </div>
        )}
      </div>
    </Panel>
  );
}

function CompetenciesPanel({
  competencies,
}: {
  competencies: ResumeAiAnalysis["competencies"];
}) {
  return (
    <Panel className="p-5 sm:p-6">
      <ModuleHeading
        index={5}
        icon={TargetIcon}
        tone="blue"
        title="核心能力分析"
        description="只依据简历中的职业相关证据评估，无直接证据时标记待核实"
      />
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {competencyMeta.map((item) => (
          <InsightBlock
            key={item.key}
            label={item.label}
            insight={competencies[item.key]}
          />
        ))}
      </div>
    </Panel>
  );
}

function StrengthsPanel({
  strengths,
}: {
  strengths: ResumeAiStrength[];
}) {
  return (
    <Panel className="p-5 sm:p-6">
      <ModuleHeading
        index={6}
        icon={TrendingUpIcon}
        tone="emerald"
        title="候选人优势"
        description="每项优势都必须有简历原文支撑，不为凑数量编造"
        countLabel={`${strengths.length} 项`}
      />
      {strengths.length > 0 ? (
        <div className="mt-5 grid gap-3 lg:grid-cols-2">
          {strengths.map((strength, index) => (
            <article
              key={`${index}-${strength.title}`}
              className="rounded-2xl border border-cyan-100 bg-gradient-to-br from-cyan-50/50 via-white to-white p-4"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-cyan-50 text-[10px] font-semibold text-cyan-700 ring-1 ring-cyan-100">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="break-words text-sm font-semibold leading-6 text-navy-950">
                      {strength.title}
                    </h4>
                    {strength.needsVerification ? (
                      <StatusBadge tone="amber">待核实</StatusBadge>
                    ) : null}
                  </div>
                  <p className="mt-1.5 break-words text-xs leading-6 text-slate-600">
                    {strength.assessment}
                  </p>
                  <EvidenceList
                    evidence={strength.evidence}
                    tone="emerald"
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs text-slate-500">
          本次未生成有足够原文证据的优势项。
        </div>
      )}
    </Panel>
  );
}

function RisksPanel({ risks }: { risks: ResumeAiRisk[] }) {
  return (
    <Panel className="p-5 sm:p-6">
      <ModuleHeading
        index={7}
        icon={AlertTriangleIcon}
        tone="amber"
        title="潜在风险与待核实信息"
        description="识别职业信息缺口和证据薄弱处，不等同于负面评价或淘汰结论"
        countLabel={`${risks.length} 项`}
      />
      {risks.length > 0 ? (
        <div className="mt-5 space-y-3">
          {risks.map((risk, index) => (
            <article
              key={`${index}-${risk.finding}`}
              className="rounded-2xl border border-amber-100 bg-amber-50/30 p-4"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-100 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="amber">{risk.category}</StatusBadge>
                    <span className="text-[11px] font-medium text-amber-700">
                      待核实
                    </span>
                  </div>
                  <p className="mt-2 break-words text-sm font-medium leading-6 text-navy-950">
                    {risk.finding}
                  </p>
                  <EvidenceList
                    evidence={risk.evidence}
                    tone="amber"
                    emptyLabel="简历中没有可直接引用的原文，属于待补充或待核实信息。"
                  />
                  <div className="mt-3 rounded-xl border border-amber-100 bg-white/80 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-navy-950">
                      <LightbulbIcon className="h-3.5 w-3.5 text-amber-600" />
                      核实建议
                    </p>
                    <p className="mt-1 break-words text-xs leading-6 text-slate-600">
                      {risk.verificationSuggestion}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
          本次未识别到明显的职业信息缺口。仍建议结合原简历和面试进行人工核实。
        </div>
      )}
    </Panel>
  );
}

function InterviewQuestionsPanel({
  questions,
}: {
  questions: ResumeAiInterviewQuestion[];
}) {
  return (
    <Panel className="p-5 sm:p-6">
      <ModuleHeading
        index={8}
        icon={MessageSquareIcon}
        tone="cyan"
        title="面试建议"
        description="围绕候选人的具体经历、成果和待核实点设计问题与追问"
        countLabel={`${questions.length} 个`}
      />
      <div className="mt-5 space-y-3">
        {questions.map((item, index) => (
          <article
            key={`${index}-${item.question}`}
            className="rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy-950 text-[10px] font-semibold text-white">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1">
                <h4 className="break-words text-sm font-semibold leading-6 text-navy-950">
                  {item.question}
                </h4>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3">
                    <p className="text-[11px] font-semibold text-blue-700">
                      考察目的
                    </p>
                    <p className="mt-1 break-words text-xs leading-6 text-slate-600">
                      {item.purpose}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-[#fbfdff] p-3">
                    <p className="text-[11px] font-semibold text-slate-600">
                      追问方向
                    </p>
                    <p className="mt-1 break-words text-xs leading-6 text-slate-600">
                      {item.followUp}
                    </p>
                  </div>
                </div>
                <EvidenceList
                  evidence={item.evidence}
                  emptyLabel="针对简历中尚未提供的信息设计，无直接引文。"
                />
              </div>
            </div>
          </article>
        ))}
      </div>
    </Panel>
  );
}

function AnalysisResults({
  data,
  isRefreshing,
}: {
  data: ResumeAiAnalysisData;
  isRefreshing: boolean;
}) {
  const { analysis, meta } = data;

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-emerald-100 bg-emerald-50/50 px-4 py-3 text-[11px] leading-5 text-slate-600">
        <StatusBadge tone={isRefreshing ? "cyan" : "emerald"}>
          {isRefreshing ? "重新分析中 · 当前为上次结果" : "AI 分析完成"}
        </StatusBadge>
        <span>
          模型：<strong className="font-semibold text-navy-950">{meta.model}</strong>
        </span>
        <span>
          输入 {meta.usage.promptTokens.toLocaleString("zh-CN")} · 输出{" "}
          {meta.usage.completionTokens.toLocaleString("zh-CN")} · 合计{" "}
          {meta.usage.totalTokens.toLocaleString("zh-CN")} Token
        </span>
        <span className="text-slate-500">服务端真实调用 DeepSeek 官方 API</span>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-[11px] leading-5 text-blue-900/75">
        <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <p>
          AI 分析仅作为招聘辅助，不构成录用或淘汰决定。请结合原简历与面试逐项核实，不得依据性别、年龄、籍贯等敏感特征作出招聘决定。
        </p>
      </div>

      <ProfilePanel profile={analysis.profile} />
      <WorkExperiencePanel workExperience={analysis.workExperience} />
      <EducationPanel education={analysis.education} />
      <ProjectExperiencePanel
        projectExperience={analysis.projectExperience}
      />
      <CompetenciesPanel competencies={analysis.competencies} />
      <StrengthsPanel strengths={analysis.strengths} />
      <RisksPanel risks={analysis.risks} />
      <InterviewQuestionsPanel questions={analysis.interviewQuestions} />
    </div>
  );
}

function IntroPanel() {
  return (
    <Panel className="mt-4 overflow-hidden">
      <div className="relative p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-cyan-50 blur-2xl"
        />
        <div className="relative">
          <div className="flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-navy-950 text-cyan-300 shadow-lg shadow-navy-950/15">
              <SparklesIcon className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-semibold tracking-tight text-navy-950">
                由 DeepSeek 生成有原文证据的结构化分析
              </h3>
              <p className="mt-1.5 text-xs leading-6 text-slate-500 sm:text-sm">
                点击上方按钮后，服务端会把当前简历的提取文字交给 DeepSeek
                理解分析，并校验结构、问题数量和每条证据是否来自简历原文。校验失败的结果不会展示。
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {analysisDimensions.map((dimension) => {
              const Icon = dimension.icon;
              return (
                <div
                  key={dimension.title}
                  className="flex items-start gap-2.5 rounded-2xl border border-slate-100 bg-white/85 p-3"
                >
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ring-1 ${accentSurfaceClasses[dimension.tone]}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-navy-950">
                      {dimension.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-5 text-slate-500">
                      {dimension.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-[11px] leading-5 text-blue-900/75">
            <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <p>
              点击分析后，当前简历的提取文字会发送给 DeepSeek 官方 API；不会再次上传原始文件，浏览器不会接触 API Key。
              AI 只分析职业相关内容，不将性别、年龄、籍贯等敏感特征作为评价依据，也不能替代人工判断。
            </p>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function LoadingPanel() {
  return (
    <Panel className="mt-4 p-5 sm:p-6">
      <div role="status" aria-live="polite" className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
          <span
            aria-hidden="true"
            className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600 motion-reduce:animate-none"
          />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-navy-950">
            DeepSeek 正在阅读简历并生成分析…
          </h3>
          <p className="mt-1.5 text-xs leading-5 text-slate-500">
            请求已由服务端发出，通常需要十余秒。请不要关闭或刷新页面。
          </p>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="mt-5 grid gap-3 lg:grid-cols-3"
      >
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="animate-pulse rounded-2xl border border-slate-100 bg-[#fbfdff] p-4 motion-reduce:animate-none"
          >
            <div className="h-3 w-24 rounded-full bg-slate-200" />
            <div className="mt-4 h-2.5 w-full rounded-full bg-slate-100" />
            <div className="mt-2 h-2.5 w-11/12 rounded-full bg-slate-100" />
            <div className="mt-2 h-2.5 w-4/5 rounded-full bg-slate-100" />
          </div>
        ))}
      </div>
    </Panel>
  );
}

function formatAnalysisDate(value: string) {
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

export function ResumeAiAnalysisSection({
  candidateId,
  resumeId,
  initialData = null,
  initialHistory = [],
}: {
  candidateId?: string;
  resumeId?: string;
  initialData?: ResumeAiAnalysisData | null;
  initialHistory?: ResumeAiHistoryRecord[];
}) {
  const isResumeDiagnosis = Boolean(resumeId);
  const targetId = resumeId ?? candidateId ?? "";
  const requestEndpoint = isResumeDiagnosis
    ? "/api/job-seekers/resume-deep-analysis"
    : RESUME_AI_ENDPOINT;
  const [analysisData, setAnalysisData] =
    useState<ResumeAiAnalysisData | null>(
      initialData ?? initialHistory[0]?.data ?? null,
    );
  const [analysisHistory, setAnalysisHistory] = useState<
    ResumeAiHistoryRecord[]
  >(initialHistory);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(
    initialHistory[0]?.id ?? null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [historyMessage, setHistoryMessage] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [deletingAnalysisId, setDeletingAnalysisId] = useState<string | null>(
    null,
  );
  const [isLoadingMoreHistory, setIsLoadingMoreHistory] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(
    initialHistory.length >= 20,
  );
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const canAnalyze = Boolean(targetId) && !isLoading;
  const actionLabel = isLoading
    ? isResumeDiagnosis
      ? "DeepSeek 正在诊断…"
      : "DeepSeek 正在分析…"
    : analysisData
      ? isResumeDiagnosis
        ? "重新诊断"
        : "重新分析"
      : errorMessage
        ? isResumeDiagnosis
          ? "重试诊断"
          : "重试分析"
        : isResumeDiagnosis
          ? "开始 AI 简历诊断"
          : "开始 AI 深度分析";

  async function handleAnalyze() {
    if (!canAnalyze) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setErrorMessage(null);
    setHistoryError(null);
    setHistoryMessage(null);

    try {
      const response = await fetch(requestEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isResumeDiagnosis ? { resumeId: targetId } : { candidateId: targetId },
        ),
        signal: controller.signal,
        cache: "no-store",
      });

      let payload: ResumeAiResponse | null = null;
      try {
        payload = (await response.json()) as ResumeAiResponse;
      } catch {
        payload = null;
      }

      if (!payload) {
        setErrorMessage(
          "AI 分析服务返回了无法识别的内容，请稍后重新分析。",
        );
        return;
      }

      if (!response.ok || !payload.ok) {
        setErrorMessage(
          !payload.ok
            ? payload.error.message
            : "AI 分析失败，请稍后重新分析。",
        );
        return;
      }

      const record: ResumeAiHistoryRecord = {
        id: payload.recordId,
        data: payload.data,
        createdAt: payload.createdAt,
      };
      setAnalysisData(payload.data);
      setAnalysisHistory((previous) => [
        record,
        ...previous.filter((item) => item.id !== record.id),
      ]);
      setSelectedAnalysisId(record.id);
      setHistoryMessage("新的 AI 分析结果已保存到历史记录。");
    } catch {
      if (controller.signal.aborted) return;
      setErrorMessage(
        "无法连接 AI 分析服务，请检查网络后重新分析。",
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
  }

  async function handleLoadMoreHistory() {
    if (isLoadingMoreHistory || isLoading) return;
    const baseEndpoint = isResumeDiagnosis
      ? `/api/job-seekers/resumes/${resumeId}/deep-analyses`
      : `/api/recruiters/candidates/${candidateId}/analyses`;
    setIsLoadingMoreHistory(true);
    setHistoryError(null);
    try {
      const response = await fetch(
        `${baseEndpoint}?limit=20&offset=${analysisHistory.length}`,
      );
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: ResumeAiHistoryRecord[] }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setHistoryError(
          payload && !payload.ok
            ? payload.error?.message || "更多历史分析加载失败，请稍后重试。"
            : "更多历史分析加载失败，请稍后重试。",
        );
        return;
      }
      const incoming = payload.data;
      setAnalysisHistory((previous) => [
        ...previous,
        ...incoming.filter(
          (item) => !previous.some((existing) => existing.id === item.id),
        ),
      ]);
      setHasMoreHistory(incoming.length === 20);
    } catch {
      setHistoryError("无法连接服务，请稍后重试。");
    } finally {
      setIsLoadingMoreHistory(false);
    }
  }

  function showHistoryAnalysis(record: ResumeAiHistoryRecord) {
    if (isLoading || deletingAnalysisId) return;
    setSelectedAnalysisId(record.id);
    setAnalysisData(record.data);
    setErrorMessage(null);
    setHistoryError(null);
    setHistoryMessage(null);
  }

  async function handleDeleteHistoryAnalysis(
    record: ResumeAiHistoryRecord,
  ) {
    if (isLoading || deletingAnalysisId) return;
    if (
      !window.confirm(
        isResumeDiagnosis
          ? "确定删除这次历史简历诊断吗？删除后无法恢复，不影响原始简历、优化记录与匹配记录。"
          : "确定删除这条历史 AI 深度分析吗？删除后无法恢复，不影响候选人档案、原始简历与匹配记录。",
      )
    ) {
      return;
    }
    setDeletingAnalysisId(record.id);
    setHistoryError(null);
    setHistoryMessage(null);
    try {
      const response = await fetch(
        isResumeDiagnosis
          ? `/api/job-seekers/resumes/${encodeURIComponent(targetId)}/deep-analyses/${encodeURIComponent(record.id)}`
          : `/api/recruiters/candidates/${encodeURIComponent(targetId)}/analyses/${encodeURIComponent(record.id)}`,
        { method: "DELETE" },
      );
      const payload = (await response.json().catch(() => null)) as
        | { ok: true }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setHistoryError(
          payload && !payload.ok
            ? payload.error?.message || "历史 AI 分析删除失败，请稍后重试。"
            : "历史 AI 分析删除失败，请稍后重试。",
        );
        return;
      }
      const remaining = analysisHistory.filter(
        (item) => item.id !== record.id,
      );
      setAnalysisHistory(remaining);
      if (selectedAnalysisId === record.id) {
        const next = remaining[0] ?? null;
        setSelectedAnalysisId(next?.id ?? null);
        setAnalysisData(next?.data ?? null);
        setErrorMessage(null);
      }
      setHistoryMessage("该条历史 AI 分析已删除。");
    } catch {
      setHistoryError("无法连接服务，请稍后重试。");
    } finally {
      setDeletingAnalysisId(null);
    }
  }

  const viewingOlderAnalysis =
    Boolean(selectedAnalysisId) &&
    analysisHistory.length > 0 &&
    selectedAnalysisId !== analysisHistory[0]?.id;
  const badgeTone = analysisData
    ? "navy"
    : isLoading
      ? "cyan"
      : errorMessage
        ? "amber"
        : "blue";
  const badgeLabel = analysisData
    ? `DeepSeek · ${analysisData.meta.model}`
    : isLoading
      ? "DeepSeek 分析中"
      : "DeepSeek 官方 API";

  return (
    <section
      id="ai-analysis"
      aria-labelledby="resume-ai-analysis-heading"
      aria-busy={isLoading}
      className="mt-5 scroll-mt-[92px]"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            {isResumeDiagnosis ? "DeepSeek 简历诊断" : "DeepSeek 深度分析"}
          </p>
          <h2
            id="resume-ai-analysis-heading"
            className="mt-2 text-xl font-semibold tracking-tight text-navy-950 sm:text-2xl"
          >
            {isResumeDiagnosis ? "AI 简历诊断" : "AI 简历深度分析"}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">
            {isResumeDiagnosis
              ? "基于你上传的简历文字，分析职业画像、经历、能力、优势、风险与面试准备方向，并为判断附上原文证据。诊断仅用于辅助准备，不代表录用结论。"
              : "基于已提取的简历文字，深入分析职业画像、经历、能力、优势、风险与面试问题，并为每项判断附上原文证据。"}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-2 sm:flex-row sm:items-center lg:flex-col lg:items-end">
          <StatusBadge tone={badgeTone}>{badgeLabel}</StatusBadge>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!canAnalyze}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all duration-200 hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none"
          >
            {isLoading ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"
                />
                {actionLabel}
              </>
            ) : (
              <>
                <SparklesIcon className="h-4 w-4" />
                {actionLabel}
              </>
            )}
          </button>
          <p className="text-[11px] leading-4 text-slate-500">
            点击后将由服务端发送提取文字，不发送 API Key
          </p>
        </div>
      </div>

      {analysisHistory.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-navy-950">
                历史 AI 分析
              </p>
              <p className="mt-1 text-[11px] leading-5 text-slate-500">
                共 {analysisHistory.length} 次已保存结果。可切换查看历史版本，或删除单条历史结果。
              </p>
            </div>
            <StatusBadge tone={viewingOlderAnalysis ? "amber" : "emerald"}>
              {viewingOlderAnalysis ? "正在查看历史版本" : "最新结果"}
            </StatusBadge>
          </div>

          {historyError ? (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900"
            >
              {historyError}
            </p>
          ) : null}
          {historyMessage ? (
            <p
              role="status"
              className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
            >
              {historyMessage}
            </p>
          ) : null}

          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {analysisHistory.map((record) => {
              const active = record.id === selectedAnalysisId;
              const isLatest = record.id === analysisHistory[0]?.id;
              const deleting = deletingAnalysisId === record.id;
              return (
                <div
                  key={record.id}
                  className={`flex items-center gap-1 rounded-xl border p-1.5 ${
                    active
                      ? "border-blue-300 bg-blue-50/60"
                      : "border-slate-100 bg-[#fbfdff]"
                  }`}
                >
                  <button
                    type="button"
                    disabled={
                      isLoading || deletingAnalysisId !== null
                    }
                    onClick={() => showHistoryAnalysis(record)}
                    aria-label={`查看 ${formatAnalysisDate(record.createdAt)} 的历史 AI 分析`}
                    className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-wait disabled:opacity-60"
                  >
                    <span className="block text-[11px] font-semibold text-navy-950">
                      {isLatest ? "最新分析" : "历史分析"} ·{" "}
                      {formatAnalysisDate(record.createdAt)}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-5 text-slate-500">
                      {record.data.meta.model} ·{" "}
                      {record.data.analysis.strengths.length} 项优势 ·{" "}
                      {record.data.analysis.interviewQuestions.length} 个面试问题
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      isLoading || deletingAnalysisId !== null
                    }
                    onClick={() => void handleDeleteHistoryAnalysis(record)}
                    aria-label={`删除 ${formatAnalysisDate(record.createdAt)} 的历史 AI 分析`}
                    className="shrink-0 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    {deleting ? "删除中…" : "删除"}
                  </button>
                </div>
              );
            })}
          </div>
          <LoadMoreButton
            hasMore={hasMoreHistory}
            isLoading={isLoadingMoreHistory}
            onClick={() => void handleLoadMoreHistory()}
            label="加载更多历史分析"
          />
        </div>
      ) : null}

      {isLoading ? (
        <p role="status" className="sr-only">
          {analysisData
            ? "DeepSeek 正在重新分析，当前仍显示上一次成功分析的结果。"
            : "DeepSeek 正在分析简历，请稍候。"}
        </p>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold">AI 分析未完成</p>
            <p className="mt-1 text-xs leading-5 text-amber-900/80">
              {errorMessage}
              {analysisData
                ? " 下方仍显示上一次成功分析的结果。"
                : ""}
            </p>
          </div>
        </div>
      ) : null}

      {analysisData ? (
        <AnalysisResults data={analysisData} isRefreshing={isLoading} />
      ) : isLoading ? (
        <LoadingPanel />
      ) : (
        <IntroPanel />
      )}
    </section>
  );
}
