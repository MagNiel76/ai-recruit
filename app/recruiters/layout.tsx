import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { WorkbenchShell } from "@/components/workbench/shell";
import { getCurrentUser } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: {
    default: "招聘方工作台 | AI Recruit",
    template: "%s | 招聘方工作台 | AI Recruit",
  },
  description:
    "AI Recruit 招聘方工作台：管理在招岗位、简历库、候选人及人岗匹配结果。",
};

export default async function RecruitersLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "recruiter") redirect("/job-seekers");

  return (
    <WorkbenchShell role="recruiter" user={user}>
      {children}
    </WorkbenchShell>
  );
}
