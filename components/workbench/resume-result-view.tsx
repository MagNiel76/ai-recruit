"use client";

import type { ReactNode } from "react";
import {
  ChevronDownIcon,
  SparklesIcon,
  TrendingUpIcon,
} from "@/components/icons";
import {
  Avatar,
  Panel,
  StatusBadge,
  type IconComponent,
} from "@/components/workbench/ui";
import { AlertTriangleIcon } from "@/components/workbench/resume-parser-icons";
import type {
  ParsedResumeData,
  ResumeAnalysis,
  ResumeAnalysisItem,
} from "@/lib/resume-parser/types";

function MissingValue() {
  return <span className="font-normal text-slate-500">未识别</span>;
}

function EmptyField({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-4 py-4 text-xs leading-5 text-slate-500">
      {children}
    </div>
  );
}

function ReviewNotice({
  rawText,
  reasons,
}: {
  rawText: string;
  reasons: string[];
}) {
  if (reasons.length === 0) return null;

  return (
    <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2.5">
      <div className="flex items-start gap-2 text-[11px] leading-5 text-amber-800">
        <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          <span className="font-semibold">待确认：</span>
          {reasons.join("；")}。已保留原始文本，请对照原文确认。
        </p>
      </div>
      {rawText ? (
        <details className="group mt-2 overflow-hidden rounded-lg border border-amber-100 bg-white/80">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 [&::-webkit-details-marker]:hidden">
            查看该条原始文本
            <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-180" />
          </summary>
          <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words border-t border-amber-100 px-2.5 py-2 font-sans text-[11px] leading-5 text-slate-600">
            {rawText}
          </pre>
        </details>
      ) : null}
    </div>
  );
}

function ProfileSection({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-slate-100 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-navy-950">{title}</h3>
        {typeof count === "number" ? (
          <span className="text-[11px] text-slate-500">共 {count} 条</span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function DescriptionBullets({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
      {items.map((line, index) => (
        <li
          key={`${index}-${line}`}
          className="flex items-start gap-2 text-xs leading-6 text-slate-600"
        >
          <span
            aria-hidden="true"
            className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400"
          />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

export function ResumeCandidateProfile({
  result,
}: {
  result: ParsedResumeData;
}) {
  const { structured, analysis, warnings } = result;
  const { basicInfo, education, workExperience, projectExperience, skills } =
    structured;
  const years = structured.yearsOfExperience;
  const headline =
    workExperience.find((item) => item.role)?.role ?? "候选人档案";
  const yearsSourceLabel =
    years.source === "calculated"
      ? { label: "基于时间估算", tone: "blue" as const }
      : years.source === "stated"
        ? { label: "来自简历自述", tone: "amber" as const }
        : { label: "无法可靠计算", tone: "slate" as const };

  return (
    <div>
      {warnings.length > 0 ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold">解析提示</p>
            <ul className="mt-1 space-y-1 text-xs leading-5 text-amber-900/80">
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="mt-5 rounded-2xl bg-gradient-to-br from-[#f4f8ff] via-white to-white p-4 ring-1 ring-blue-50 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <Avatar
              initials={basicInfo.name?.trim().slice(0, 1).toUpperCase() || "候"}
              tone="blue"
              size="lg"
            />
            <div className="min-w-0">
              <h2 className="truncate text-xl font-semibold tracking-tight text-navy-950">
                {basicInfo.name ?? "姓名未识别"}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{headline}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <StatusBadge tone="slate">规则提取</StatusBadge>
                <StatusBadge tone="blue">
                  {result.fileType === "pdf" ? "PDF" : "DOCX"}
                </StatusBadge>
              </div>
            </div>
          </div>

          <div className="shrink-0 rounded-2xl border border-blue-100 bg-white px-4 py-3 shadow-sm lg:min-w-[178px]">
            <p className="text-[11px] text-slate-500">工作年限（规则估算）</p>
            <p className="mt-1 text-xl font-semibold leading-none tracking-tight text-navy-950">
              {years.label}
            </p>
            <div className="mt-2">
              <StatusBadge tone={yearsSourceLabel.tone}>
                {yearsSourceLabel.label}
              </StatusBadge>
            </div>
          </div>
        </div>
        <p className="mt-3 border-t border-blue-100/70 pt-3 text-[11px] leading-5 text-slate-500">
          <span className="font-medium text-slate-600">年限依据：</span>
          {years.basis}
        </p>
      </div>

      <div className="mt-5 space-y-5">
        <ProfileSection title="基本信息">
          <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">姓名</dt>
              <dd className="mt-1 break-words font-medium text-navy-950">
                {basicInfo.name ?? <MissingValue />}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">所在城市</dt>
              <dd className="mt-1 font-medium text-navy-950">
                {basicInfo.location ?? <MissingValue />}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">邮箱</dt>
              <dd className="mt-1 break-all font-medium text-navy-950">
                {basicInfo.email ?? <MissingValue />}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">电话</dt>
              <dd className="mt-1 font-medium text-navy-950">
                {basicInfo.phone ?? <MissingValue />}
              </dd>
            </div>
            {basicInfo.links.length > 0 ? (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">链接</dt>
                <dd className="mt-1 space-y-1 break-all font-medium text-blue-700">
                  {basicInfo.links.map((link) => (
                    <p key={link}>{link}</p>
                  ))}
                </dd>
              </div>
            ) : null}
          </dl>
        </ProfileSection>

        <ProfileSection title="教育经历" count={education.length}>
          {education.length > 0 ? (
            <div className="mt-3 space-y-3">
              {education.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-100 bg-[#fbfdff] p-4"
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <p className="text-sm font-semibold text-navy-950">
                      {item.school ?? "学校未识别"}
                    </p>
                    <p className="shrink-0 text-xs text-slate-500">
                      {item.period ?? "时间未识别"}
                    </p>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-slate-600">
                    专业：{item.major ?? <MissingValue />}
                    <span className="mx-2 text-slate-300">·</span>
                    学历：{item.degree ?? <MissingValue />}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyField>未识别到教育经历，可展开左侧原始文本核对。</EmptyField>
          )}
        </ProfileSection>

        <ProfileSection title="工作经历" count={workExperience.length}>
          {workExperience.length > 0 ? (
            <div className="mt-3 space-y-3">
              {workExperience.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-100 bg-[#fbfdff] p-4"
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-navy-950">
                          {item.company ?? "公司未识别"}
                        </p>
                        {item.needsReview ? (
                          <StatusBadge tone="amber">待确认</StatusBadge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-blue-700">
                        {item.role ?? "职位未识别"}
                      </p>
                    </div>
                    <p className="shrink-0 text-xs text-slate-500">
                      {item.period ?? "时间未识别"}
                    </p>
                  </div>
                  {item.description.length > 0 ? (
                    <DescriptionBullets items={item.description} />
                  ) : (
                    <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      未识别到具体工作描述
                    </p>
                  )}
                  <ReviewNotice
                    rawText={item.rawText}
                    reasons={item.reviewReasons}
                  />
                </div>
              ))}
            </div>
          ) : (
            <EmptyField>未识别到工作经历，无法可靠计算工作年限。</EmptyField>
          )}
        </ProfileSection>

        <ProfileSection title="项目经历" count={projectExperience.length}>
          {projectExperience.length > 0 ? (
            <div className="mt-3 space-y-3">
              {projectExperience.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-100 bg-[#fbfdff] p-4"
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-navy-950">
                          {item.name ?? "项目名称未识别"}
                        </p>
                        {item.needsReview ? (
                          <StatusBadge tone="amber">待确认</StatusBadge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-blue-700">
                        {item.role ?? "项目角色未识别"}
                      </p>
                    </div>
                    <p className="shrink-0 text-xs text-slate-500">
                      {item.period ?? "时间未识别"}
                    </p>
                  </div>
                  {item.description.length > 0 ? (
                    <DescriptionBullets items={item.description} />
                  ) : (
                    <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      未识别到具体项目描述
                    </p>
                  )}
                  <ReviewNotice
                    rawText={item.rawText}
                    reasons={item.reviewReasons}
                  />
                </div>
              ))}
            </div>
          ) : (
            <EmptyField>
              未识别到项目经历。若简历确实没有项目经历，可忽略此项；否则请展开左侧原始文本核对。
            </EmptyField>
          )}
        </ProfileSection>

        <ProfileSection title="专业技能" count={skills.length}>
          {skills.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                >
                  {skill}
                </span>
              ))}
            </div>
          ) : (
            <EmptyField>未识别到专业技能，建议查看原文确认。</EmptyField>
          )}
        </ProfileSection>
      </div>
    </div>
  );
}

const analysisStyles: Record<
  "strengths" | "highlights" | "verificationItems",
  {
    title: string;
    description: string;
    icon: IconComponent;
    iconClassName: string;
    numberClassName: string;
    badgeTone: "blue" | "cyan" | "amber";
  }
> = {
  strengths: {
    title: "候选人优势",
    description: "从年限、教育、技能与经历线索中提取的积极信号",
    icon: TrendingUpIcon,
    iconClassName: "bg-blue-50 text-blue-700 ring-blue-100",
    numberClassName: "bg-blue-50 text-blue-700 ring-blue-100",
    badgeTone: "blue",
  },
  highlights: {
    title: "经验亮点",
    description: "从工作与项目描述中提取的具体职责或量化成果",
    icon: SparklesIcon,
    iconClassName: "bg-cyan-50 text-cyan-700 ring-cyan-100",
    numberClassName: "bg-cyan-50 text-cyan-700 ring-cyan-100",
    badgeTone: "cyan",
  },
  verificationItems: {
    title: "待核实信息",
    description: "需要对照原简历或后续沟通确认的字段与疑点",
    icon: AlertTriangleIcon,
    iconClassName: "bg-amber-50 text-amber-700 ring-amber-100",
    numberClassName: "bg-amber-50 text-amber-700 ring-amber-100",
    badgeTone: "amber",
  },
};

export function ResumeAnalysisGrid({
  analysis,
}: {
  analysis: ResumeAnalysis;
}) {
  const keys: Array<keyof typeof analysisStyles> = [
    "strengths",
    "highlights",
    "verificationItems",
  ];

  return (
    <section aria-labelledby="resume-analysis-heading" className="mt-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            规则分析
          </p>
          <h2
            id="resume-analysis-heading"
            className="mt-2 text-xl font-semibold tracking-tight text-navy-950 sm:text-2xl"
          >
            候选人分析
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">
            以下内容由本地规则自动生成，未接入大模型，仅供招聘团队初步参考与人工复核。
          </p>
        </div>
        <StatusBadge tone="slate" className="self-start sm:self-auto">
          规则分析 · 未接入大模型
        </StatusBadge>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {keys.map((key) => {
          const style = analysisStyles[key];
          const items: ResumeAnalysisItem[] = analysis[key];
          const Icon = style.icon;

          return (
            <Panel key={key} className="h-full p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ring-1 ${style.iconClassName}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <StatusBadge tone={style.badgeTone}>
                  {items.length} 条
                </StatusBadge>
              </div>
              <h3 className="mt-4 text-base font-semibold tracking-tight text-navy-950">
                {style.title}
              </h3>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                {style.description}
              </p>

              <ol className="mt-4 space-y-4">
                {items.map((item, index) => (
                  <li key={item.id} className="flex gap-3">
                    <span
                      className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold ring-1 ${style.numberClassName}`}
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold leading-6 text-navy-950">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs leading-6 text-slate-500">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          );
        })}
      </div>
    </section>
  );
}
