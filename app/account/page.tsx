import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountSettings } from "@/components/account/account-settings";
import { AccountMfaPanel } from "@/components/account/mfa-panel";
import { DesktopSettingsPanel } from "@/components/account/desktop-settings-panel";
import { AccountTrustPanel } from "@/components/account/account-trust-panel";
import { ArrowLeftIcon, ChartBarIcon } from "@/components/icons";
import { WorkbenchShell } from "@/components/workbench/shell";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { getCurrentUser } from "@/lib/server/auth";
import { getAdminMembership } from "@/lib/server/admin";
import { getAdminMfaStatus } from "@/lib/server/mfa";

export const metadata: Metadata = {
  title: "账号与资料",
};

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const workspaceHref =
    user.role === "recruiter" ? "/recruiters" : "/job-seekers";
  const membership = await getAdminMembership(user.id);
  const mfa = membership
    ? await getAdminMfaStatus(user.id)
    : { enabled: false, locked: false };

  return (
    <WorkbenchShell role={user.role} user={user}>
      <PageIntro
        eyebrow="账号与资料"
        title="管理你的资料与账号安全"
        description="更新个人资料、修改登录密码、导出账号数据，或在需要时永久注销账号。你的简历、岗位、分析记录、匹配和面试数据只属于当前账号；注销会删除个人业务数据，并保留去标识化的必要财务与审计记录。"
        actions={
          <>
            <ButtonLink
              href="/api/auth/export"
              variant="secondary"
            >
              导出我的数据
            </ButtonLink>
            <ButtonLink
              href="/account/usage"
              variant="secondary"
              icon={<ChartBarIcon className="h-4 w-4" />}
            >
              AI 用量与费用
            </ButtonLink>
            <ButtonLink
              href={workspaceHref}
              variant="secondary"
              icon={<ArrowLeftIcon className="h-4 w-4" />}
            >
              返回工作台
            </ButtonLink>
          </>
        }
      />
      <AccountTrustPanel user={user} />
      <DesktopSettingsPanel />
      {membership ? <AccountMfaPanel enabled={mfa.enabled} /> : null}
      <AccountSettings user={user} />
    </WorkbenchShell>
  );
}
