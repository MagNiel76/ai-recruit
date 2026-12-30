import type { Metadata } from "next";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { SeekerInterviewWorkspace } from "@/components/workbench/seeker-interview-workspace";
import { requirePageUser } from "@/lib/server/page-auth";
import {
  getLatestActiveInterview,
  listInterviewSessions,
} from "@/lib/server/interview-data";
import { listSeekerResumes } from "@/lib/server/seeker-data";

export const metadata: Metadata = {
  title: "AI 模拟面试",
};

export default async function InterviewPage({
  searchParams,
}: {
  searchParams: Promise<{
    resumeId?: string | string[];
    targetRole?: string | string[];
    new?: string | string[];
  }>;
}) {
  const user = await requirePageUser("seeker");
  const params = await searchParams;
  const defaultResumeId =
    typeof params.resumeId === "string" ? params.resumeId : null;
  const targetRoleParam =
    typeof params.targetRole === "string" ? params.targetRole.trim() : "";
  const defaultTargetRole =
    targetRoleParam.length > 0 && targetRoleParam.length <= 120
      ? targetRoleParam
      : null;
  const startNew = params.new === "1";
  const [resumes, active, history] = await Promise.all([
    listSeekerResumes(user.id),
    getLatestActiveInterview(user.id),
    listInterviewSessions(user.id, 6),
  ]);

  return (
    <>
      <PageIntro
        eyebrow="AI 模拟面试"
        title="把每一次练习，变成更清晰的表达"
        description="输入目标岗位，由 DeepSeek 生成 5 个针对性问题。逐题回答后获得相关性、逻辑、具体性和岗位契合度分析，全部完成后生成综合总结与下一步练习计划。所有结果保存到当前账号。"
        actions={
          <ButtonLink href="/job-seekers/resume" variant="secondary">
            管理我的简历
          </ButtonLink>
        }
      />
      <SeekerInterviewWorkspace
        resumes={resumes}
        initialActive={active}
        initialHistory={history}
        defaultResumeId={defaultResumeId}
        defaultTargetRole={defaultTargetRole}
        startNew={startNew}
      />
    </>
  );
}
