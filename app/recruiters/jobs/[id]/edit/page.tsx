import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowLeftIcon } from "@/components/icons";
import { RecruiterJobEditForm } from "@/components/workbench/recruiter-job-edit-form";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { getRecruiterJob } from "@/lib/server/job-data";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = {
  title: "编辑岗位",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function RecruiterJobEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("recruiter");
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const job = await getRecruiterJob(user.id, id);
  if (!job) notFound();

  return (
    <>
      <PageIntro
        eyebrow="编辑岗位"
        title="调整 Job Description，让画像与岗位保持同步"
        description={`正在编辑 ${job.company} · ${job.title}。保存会调用 AI 重新生成结构化画像并写入新的 JD 分析版本；旧版本、旧匹配记录和评分规则保持不变。`}
        actions={
          <ButtonLink href="/recruiters/jobs" variant="secondary" icon={<ArrowLeftIcon className="h-4 w-4" />}>
            返回岗位管理
          </ButtonLink>
        }
      />
      <RecruiterJobEditForm job={job} />
      <p className="mt-4 text-xs leading-6 text-slate-500">
        如果只想调整名称或招聘人数，当前实现仍会重新分析 JD 并消耗一次「JD 重新分析」点数；这是为了保证岗位画像与 JD 原文一致。
        <Link href="/account/plan" className="ml-1 font-semibold text-blue-700">
          查看点数
        </Link>
      </p>
    </>
  );
}
