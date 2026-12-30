import type { Metadata } from "next";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { PaginationNav } from "@/components/workbench/pagination-nav";
import { RecruiterCandidatesBoard } from "@/components/workbench/recruiter-candidates-board";
import {
  countRecruiterCandidates,
  getRecruiterCandidates,
} from "@/lib/server/recruiter-data";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = {
  title: "候选人管理",
};

export default async function RecruiterCandidatesPage({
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
  const pageSize = 20;
  const [candidates, total] = await Promise.all([
    getRecruiterCandidates(user.id, pageSize, (page - 1) * pageSize),
    countRecruiterCandidates(user.id),
  ]);

  return (
    <>
      <PageIntro
        eyebrow="候选人管理"
        title="从简历到面试进展，集中管理候选人"
        description="查看已保存的候选人档案、简历、AI 深度分析与匹配记录，收藏重点关注的人才并更新招聘阶段。"
        actions={
          <>
            <ButtonLink href="/recruiters/resume-parser">
              上传并解析新简历
            </ButtonLink>
            <ButtonLink href="/recruiters/matching" variant="secondary">
              前往人岗匹配
            </ButtonLink>
          </>
        }
      />
      <p className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs leading-6 text-blue-900/80">
        候选人按页加载。关键词、阶段和收藏筛选只作用于当前页；如需查看更早候选人，请切换下方分页。
      </p>
      <RecruiterCandidatesBoard
        initialCandidates={candidates}
        totalCount={total}
      />
      <PaginationNav
        basePath="/recruiters/candidates"
        page={page}
        pageSize={pageSize}
        total={total}
        label="候选人分页"
      />
    </>
  );
}
