import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRightIcon,
  FileTextIcon,
  SparklesIcon,
} from "@/components/icons";
import {
  Avatar,
  ButtonLink,
  PageIntro,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";
import { PaginationNav } from "@/components/workbench/pagination-nav";
import {
  countRecruiterResumes,
  listRecruiterResumes,
} from "@/lib/server/recruiter-data";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = {
  title: "简历库",
};

function formatDate(value: string) {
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

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default async function RecruiterResumesPage({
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
  const [resumes, total] = await Promise.all([
    listRecruiterResumes(user.id, pageSize, (page - 1) * pageSize),
    countRecruiterResumes(user.id),
  ]);

  return (
    <>
      <PageIntro
        eyebrow="简历库"
        title="已保存的简历"
        description="当前账号上传并解析成功的 PDF、DOCX 简历与候选人档案。原始简历、解析结果和 AI 分析均受账号权限保护。"
        actions={
          <ButtonLink
            href="/recruiters/resume-parser"
            icon={<SparklesIcon className="h-4 w-4" />}
          >
            上传并解析新简历
          </ButtonLink>
        }
      />

      <Panel className="mt-6 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
            <FileTextIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-slate-500">当前账号简历库</p>
            <p className="mt-0.5 text-sm font-semibold text-navy-950">
              共 {total} 份已解析并保存的简历
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone="emerald">已解析 {total} 份</StatusBadge>
          <StatusBadge tone="blue">支持 PDF / DOCX</StatusBadge>
        </div>
      </Panel>

      <Panel className="mt-5 p-3 sm:p-5">
        <PanelHeader
          title="最近上传"
          description="点击记录可查看候选人档案、原始简历、AI 分析与匹配记录"
          action={<StatusBadge tone="slate">本页 {resumes.length} 份</StatusBadge>}
          className="px-2 pt-2 sm:px-1 sm:pt-1"
        />

        {resumes.length > 0 ? (
          <div className="mt-2 divide-y divide-slate-100">
            {resumes.map((resume) => {
              const candidateHref = resume.candidateId
                ? `/recruiters/candidates/${resume.candidateId}`
                : "/recruiters/candidates";
              return (
                <Link
                  key={resume.id}
                  href={candidateHref}
                  className="group flex items-start gap-3 rounded-2xl px-2 py-4 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 sm:px-3"
                >
                  <Avatar
                    initials={
                      Array.from(resume.candidateName ?? resume.title)[0] ??
                      "历"
                    }
                    tone="blue"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-navy-950 transition-colors group-hover:text-blue-700">
                        {resume.candidateName ?? resume.title}
                      </p>
                      <StatusBadge tone="emerald">
                        {resume.fileType.toUpperCase()} 已解析
                      </StatusBadge>
                      <span className="ml-auto hidden text-[11px] text-slate-500 sm:inline">
                        {formatDate(resume.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{resume.fileName}</span>
                      <span>{formatFileSize(resume.fileSize)}</span>
                      <span>{resume.characterCount} 字符</span>
                    </p>
                    <p className="mt-2 text-[11px] text-slate-500 sm:hidden">
                      {formatDate(resume.createdAt)}
                    </p>
                  </div>
                  <ArrowRightIcon className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-blue-600 motion-reduce:transition-none" />
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="mx-2 my-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#fbfdff] px-5 py-12 text-center sm:mx-1">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm ring-1 ring-blue-100">
              <FileTextIcon className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-navy-950">
              还没有已保存的简历
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-5 text-slate-500">
              上传 PDF 或 DOCX 简历后会真实解析并保存到当前招聘方账号。
            </p>
            <Link
              href="/recruiters/resume-parser"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-navy-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-900"
            >
              上传并解析简历
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </Panel>
      <PaginationNav
        basePath="/recruiters/resumes"
        page={page}
        pageSize={pageSize}
        total={total}
        label="简历库分页"
      />
    </>
  );
}
