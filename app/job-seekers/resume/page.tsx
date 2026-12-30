import type { Metadata } from "next";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { SeekerResumeWorkspace } from "@/components/workbench/seeker-resume-workspace";
import { requirePageUser } from "@/lib/server/page-auth";
import { countSeekerResumes, listSeekerResumes } from "@/lib/server/seeker-data";
import { PaginationNav } from "@/components/workbench/pagination-nav";

export const metadata: Metadata = {
  title: "我的简历",
};

export default async function ResumePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const user = await requirePageUser("seeker");
  const params = await searchParams;
  const requestedPage = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isFinite(requestedPage)
    ? Math.max(1, Math.trunc(requestedPage))
    : 1;
  const pageSize = 20;
  const [resumes, total] = await Promise.all([
    listSeekerResumes(user.id, pageSize, (page - 1) * pageSize),
    countSeekerResumes(user.id),
  ]);

  return (
    <>
      <PageIntro
        eyebrow="我的简历"
        title="简历中心"
        description="上传并保存真实 PDF、DOCX 简历，查看解析结果，并以此为基础使用 AI 优化、岗位匹配和模拟面试。原始文件和解析结果仅当前账号可访问。"
        actions={
          <ButtonLink href="/job-seekers/resume-optimizer" variant="secondary">
            AI 优化简历
          </ButtonLink>
        }
      />
      <SeekerResumeWorkspace initialResumes={resumes} totalCount={total} />
      <PaginationNav
        basePath="/job-seekers/resume"
        page={page}
        pageSize={pageSize}
        total={total}
        label="我的简历分页"
      />
    </>
  );
}
