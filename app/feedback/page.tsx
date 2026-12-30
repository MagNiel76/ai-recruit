import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirect } from "next/navigation";

import { FeedbackForm } from "@/components/feedback/feedback-form";
import { WorkbenchShell } from "@/components/workbench/shell";
import { PageIntro } from "@/components/workbench/ui";
import { getCurrentUser } from "@/lib/server/auth";
import { isFeedbackEnabled } from "@/lib/server/feedback-policy";

export const metadata: Metadata = {
  title: "意见反馈",
};

export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  if (!isFeedbackEnabled()) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  const rawFrom = typeof params.from === "string" ? params.from : "/feedback";
  const pagePath =
    rawFrom.startsWith("/") && !rawFrom.startsWith("//")
      ? rawFrom.split("?")[0].slice(0, 200)
      : "/feedback";

  return (
    <WorkbenchShell role={user.role} user={user}>
      <PageIntro
        eyebrow="内测反馈"
        title="你的体验，会直接影响我们下一步做什么"
        description="这是邀请制内测的反馈入口。我们会记录反馈类型、评分、文字和来源页面；不会自动附带你的简历、岗位描述或面试回答原文。"
      />
      <FeedbackForm pagePath={pagePath} />
      <p className="mt-4 text-xs leading-6 text-slate-500">
        反馈仅用于产品改进。若涉及隐私或数据删除请求，请在类型中选择“隐私与数据”并描述具体诉求。
      </p>
    </WorkbenchShell>
  );
}
