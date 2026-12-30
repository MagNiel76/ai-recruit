import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { WorkbenchShell } from "@/components/workbench/shell";
import { getCurrentUser } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: {
    default: "求职者工作台 | AI Recruit",
    template: "%s | 求职者工作台 | AI Recruit",
  },
  description:
    "AI Recruit 求职者工作台：集中管理简历、查看智能岗位匹配并进行 AI 面试模拟。",
};

export default async function JobSeekersLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "seeker") redirect("/recruiters");

  return (
    <WorkbenchShell role="seeker" user={user}>
      {children}
    </WorkbenchShell>
  );
}
