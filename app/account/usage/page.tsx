import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ArrowLeftIcon } from "@/components/icons";
import { AiUsageDashboard } from "@/components/account/ai-usage-dashboard";
import { WorkbenchShell } from "@/components/workbench/shell";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { getAiUsageSummary } from "@/lib/server/ai-usage-data";
import { getCurrentUser } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: "AI 用量与费用",
};

const dayOptions = [7, 30, 90] as const;

export default async function AiUsagePage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  const requestedDays =
    typeof params.days === "string" ? Number(params.days) : 30;
  const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
  const summary = await getAiUsageSummary(user.id, days);
  const workspaceHref =
    user.role === "recruiter" ? "/recruiters" : "/job-seekers";

  return (
    <WorkbenchShell role={user.role} user={user}>
      <PageIntro
        eyebrow="AI 用量与费用"
        title="看清每一次 AI 调用的成本"
        description="这里只统计当前账号发起的真实 DeepSeek 调用。Token 与费用为服务端估算，包含自动重试消耗，实际扣费以 DeepSeek 账单为准。"
        actions={
          <ButtonLink
            href="/account"
            variant="secondary"
            icon={<ArrowLeftIcon className="h-4 w-4" />}
          >
            返回账号与资料
          </ButtonLink>
        }
      />

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500">统计范围</span>
        {dayOptions.map((option) => (
          <Link
            key={option}
            href={`/account/usage?days=${option}`}
            aria-current={days === option ? "page" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              days === option
                ? "border-blue-300 bg-blue-50 text-blue-800"
                : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50/50"
            }`}
          >
            最近 {option} 天
          </Link>
        ))}
        <Link
          href={workspaceHref}
          className="ml-auto text-xs font-semibold text-blue-700 hover:text-blue-800"
        >
          返回工作台
        </Link>
      </div>

      <AiUsageDashboard summary={summary} />
    </WorkbenchShell>
  );
}
