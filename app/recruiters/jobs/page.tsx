import type { Metadata } from "next";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { RecruiterJobsWorkspace } from "@/components/workbench/recruiter-jobs-workspace";
import { requirePageUser } from "@/lib/server/page-auth";
import { listRecruiterJobs } from "@/lib/server/job-data";
import { countRecruiterJobs } from "@/lib/server/job-data";
import { PaginationNav } from "@/components/workbench/pagination-nav";

export const metadata: Metadata = {
  title: "岗位管理",
};

export default async function RecruiterJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const user = await requirePageUser("recruiter");
  const params = await searchParams;
  const requestedPage = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isFinite(requestedPage)
    ? Math.max(1, Math.trunc(requestedPage))
    : 1;
  const pageSize = 8;
  const [jobs, total] = await Promise.all([
    listRecruiterJobs(user.id, pageSize, (page - 1) * pageSize),
    countRecruiterJobs(user.id),
  ]);

  return (
    <>
      <PageIntro
        eyebrow="岗位管理"
        title="用 AI 把 JD 变成清晰的岗位画像"
        description="输入真实岗位描述，由 DeepSeek 提取职责、任职要求、必备技能、加分条件与检索关键词，并识别模糊、不合理或潜在不公平的要求。岗位画像会保存到当前账号，供人岗匹配使用。"
        actions={
          <ButtonLink href="/recruiters/matching" variant="secondary">
            查看人岗匹配
          </ButtonLink>
        }
      />
      <RecruiterJobsWorkspace
        initialJobs={jobs}
        totalCount={total}
        defaultCompany={user.company ?? ""}
      />
      <PaginationNav
        basePath="/recruiters/jobs"
        page={page}
        pageSize={pageSize}
        total={total}
        label="岗位管理分页"
      />
    </>
  );
}
