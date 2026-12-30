import type { Metadata } from "next";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { RecruiterMatchingWorkspace } from "@/components/workbench/recruiter-matching-workspace";
import { requirePageUser } from "@/lib/server/page-auth";
import { listRecruiterMatches } from "@/lib/server/match-data";
import { getRecruiterCandidates } from "@/lib/server/recruiter-data";
import { listRecruiterJobs } from "@/lib/server/job-data";

export const metadata: Metadata = {
  title: "人岗匹配",
};

export default async function RecruiterMatchingPage({
  searchParams,
}: {
  searchParams: Promise<{
    candidateId?: string | string[];
    jobId?: string | string[];
  }>;
}) {
  const user = await requirePageUser("recruiter");
  const params = await searchParams;
  const defaultCandidateId =
    typeof params.candidateId === "string" ? params.candidateId : null;
  const defaultJobId =
    typeof params.jobId === "string" ? params.jobId : null;
  const [candidates, jobs, matches] = await Promise.all([
    getRecruiterCandidates(user.id),
    listRecruiterJobs(user.id),
    listRecruiterMatches(user.id, 8),
  ]);

  return (
    <>
      <PageIntro
        eyebrow="人岗匹配"
        title="让匹配结论可以被逐条复核"
        description="选择候选人和招聘岗位，由 DeepSeek 逐项比较技能、职责、工作经历、项目经验和教育加分条件。模型不直接给总分：综合匹配度由服务端按固定权重和原文证据状态计算，并保留全部判断依据。"
        actions={
          <>
            <ButtonLink href="/recruiters/candidates" variant="secondary">
              候选人管理
            </ButtonLink>
            <ButtonLink href="/recruiters/jobs" variant="secondary">
              岗位管理
            </ButtonLink>
          </>
        }
      />
      <RecruiterMatchingWorkspace
        candidates={candidates}
        jobs={jobs}
        initialMatches={matches}
        defaultCandidateId={defaultCandidateId}
        defaultJobId={defaultJobId}
      />
    </>
  );
}
