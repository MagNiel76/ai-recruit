import type { Metadata } from "next";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { SeekerJobsWorkspace } from "@/components/workbench/seeker-jobs-workspace";
import { requirePageUser } from "@/lib/server/page-auth";
import {
  listSeekerMatches,
  listSeekerResumes,
} from "@/lib/server/seeker-data";

export const metadata: Metadata = {
  title: "AI 岗位匹配",
};

export default async function JobMatchingPage({
  searchParams,
}: {
  searchParams: Promise<{ resumeId?: string | string[] }>;
}) {
  const user = await requirePageUser("seeker");
  const params = await searchParams;
  const defaultResumeId =
    typeof params.resumeId === "string" ? params.resumeId : null;
  const [resumes, matches] = await Promise.all([
    listSeekerResumes(user.id),
    listSeekerMatches(user.id, 10),
  ]);

  return (
    <>
      <PageIntro
        eyebrow="AI 岗位匹配"
        title="看清你与目标岗位的真实差距"
        description="输入目标岗位名称和岗位描述，DeepSeek 会基于你的真实简历逐项比较技能、职责、工作经历、项目经验和教育加分项。综合分数由服务端按固定权重与证据状态计算，不臆测经历，也不凭空给出匹配结论。"
        actions={
          <ButtonLink href="/job-seekers/resume" variant="secondary">
            管理我的简历
          </ButtonLink>
        }
      />
      <SeekerJobsWorkspace
        initialResumes={resumes}
        initialMatches={matches}
        defaultResumeId={defaultResumeId}
      />
    </>
  );
}
