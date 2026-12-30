import type { Metadata } from "next";
import Link from "next/link";

import { NextStepPanel } from "@/components/workbench/next-step-panel";
import { ResumeAiAnalysisSection } from "@/components/workbench/resume-ai-analysis";
import {
  ButtonLink,
  PageIntro,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";
import { requirePageUser } from "@/lib/server/page-auth";
import {
  listSeekerResumeDeepAnalyses,
  listSeekerResumes,
} from "@/lib/server/seeker-data";

export const metadata: Metadata = {
  title: "AI 简历诊断",
};

export default async function ResumeAnalysisPage({
  searchParams,
}: {
  searchParams: Promise<{ resumeId?: string | string[] }>;
}) {
  const user = await requirePageUser("seeker");
  const params = await searchParams;
  const resumes = await listSeekerResumes(user.id);
  const requestedId =
    typeof params.resumeId === "string" ? params.resumeId : null;
  const selectedResume =
    resumes.find((resume) => resume.id === requestedId) ?? resumes[0] ?? null;
  const history = selectedResume
    ? await listSeekerResumeDeepAnalyses(user.id, selectedResume.id, 20)
    : [];

  return (
    <>
      <PageIntro
        eyebrow="AI 简历诊断"
        title="先看懂自己的简历，再有针对性地优化"
        description="基于你上传的真实简历文字，DeepSeek 会分析职业画像、经历、能力、优势与风险，并给出面试准备重点。诊断只用于求职准备参考，不替代人工判断，也不代表录用结果。"
        actions={
          <ButtonLink href="/job-seekers/resume" variant="secondary">
            管理我的简历
          </ButtonLink>
        }
      />

      {!selectedResume ? (
        <Panel className="mt-6 flex flex-col items-center justify-center px-5 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <span className="text-lg font-semibold">AI</span>
          </span>
          <p className="mt-4 text-base font-semibold text-navy-950">
            还没有可以诊断的简历
          </p>
          <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
            先上传一份文本型 PDF 或 DOCX 简历。解析完成后，这里会显示 AI
            诊断入口和之前的诊断历史。
          </p>
          <ButtonLink href="/job-seekers/resume" className="mt-4">
            上传第一份简历
          </ButtonLink>
        </Panel>
      ) : (
        <>
          <Panel className="mt-6 p-5 sm:p-6">
            <PanelHeader
              title="选择要诊断的简历"
              description="不同简历分别保存诊断历史，不会混在一起"
              action={<StatusBadge tone="slate">{resumes.length} 份</StatusBadge>}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              {resumes.map((resume) => {
                const active = resume.id === selectedResume.id;
                return (
                  <Link
                    key={resume.id}
                    href={`/job-seekers/resume-analysis?resumeId=${resume.id}`}
                    aria-current={active ? "page" : undefined}
                    className={`max-w-full rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      active
                        ? "border-blue-300 bg-blue-50 text-blue-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50/50"
                    }`}
                  >
                    <span className="block break-all">
                      {resume.name} · {resume.fileName}
                    </span>
                    <span className="mt-0.5 block text-[10px] font-normal text-slate-500">
                      {resume.fileType.toUpperCase()} · {resume.characterCount} 字符
                    </span>
                  </Link>
                );
              })}
            </div>
          </Panel>

          <ResumeAiAnalysisSection
            key={selectedResume.id}
            resumeId={selectedResume.id}
            initialData={history[0]?.data ?? null}
            initialHistory={history}
          />

          {history.length > 0 ? (
            <NextStepPanel
              title="诊断完成，接下来可以这样用"
              description="把诊断结果用于下一步准备。AI 建议只作为参考，请结合真实经历判断。"
              links={[
                {
                  href: `/job-seekers/resume-optimizer?resumeId=${selectedResume.id}`,
                  title: "优化简历表达",
                  description:
                    "根据诊断结果查看逐段修改前后对比，复制或下载表达建议。",
                  actionLabel: "去优化表达",
                },
                {
                  href: `/job-seekers/jobs?resumeId=${selectedResume.id}`,
                  title: "用这份简历匹配目标岗位",
                  description:
                    "粘贴真实岗位描述，查看匹配证据、能力差距与待核实信息。",
                  actionLabel: "开始岗位匹配",
                },
              ]}
            />
          ) : null}
        </>
      )}
    </>
  );
}
