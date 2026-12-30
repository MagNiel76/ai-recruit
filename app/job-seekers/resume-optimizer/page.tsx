import type { Metadata } from "next";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { SeekerResumeOptimizerWorkspace } from "@/components/workbench/seeker-resume-optimizer-workspace";
import { requirePageUser } from "@/lib/server/page-auth";
import {
  listResumeOptimizations,
  listSeekerResumes,
} from "@/lib/server/seeker-data";

export const metadata: Metadata = {
  title: "AI 简历优化",
};

export default async function ResumeOptimizerPage({
  searchParams,
}: {
  searchParams: Promise<{ resumeId?: string | string[] }>;
}) {
  const user = await requirePageUser("seeker");
  const params = await searchParams;
  const resumes = await listSeekerResumes(user.id);
  const requestedId =
    typeof params.resumeId === "string" ? params.resumeId : null;
  const selectedResumeId =
    resumes.find((item) => item.id === requestedId)?.id ??
    resumes[0]?.id ??
    null;
  const optimizationHistory = selectedResumeId
    ? await listResumeOptimizations(user.id, selectedResumeId, 20)
    : [];
  const latestOptimization = optimizationHistory[0] ?? null;

  return (
    <>
      <PageIntro
        eyebrow="AI 简历优化"
        title="让同样的经历，被更有逻辑地表达"
        description="上传或选择简历，DeepSeek 会诊断表达问题并给出工作经历、项目经历等内容的修改前后对比。系统限制不新增经历、技能或数字，任何涉及成果数据的补充都由你本人确认后再写入简历。"
        actions={
          <ButtonLink href="/job-seekers/resume" variant="secondary">
            返回我的简历
          </ButtonLink>
        }
      />
      <SeekerResumeOptimizerWorkspace
        initialResumes={resumes}
        initialResumeId={selectedResumeId}
        initialOptimization={latestOptimization}
        initialOptimizationHistory={optimizationHistory}
      />
    </>
  );
}
