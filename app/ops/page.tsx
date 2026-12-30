import { notFound, redirect } from "next/navigation";

import { OpsConsole } from "@/components/ops/ops-console";
import { getAdminMembership } from "@/lib/server/admin";
import { getCurrentUser } from "@/lib/server/auth";
import {
  getOpsOverview,
  listOpsAudit,
  listOpsFeedback,
  listOpsUsers,
} from "@/lib/server/ops-data";
import { listBetaInvites } from "@/lib/server/invites";
import { listBillingOrders } from "@/lib/server/orders";
import { listPriceVersions } from "@/lib/server/ai-price-store";

export const dynamic = "force-dynamic";

export default async function OpsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/ops");
  const membership = await getAdminMembership(user.id);
  if (!membership) notFound();
  const [overview, users, feedback, audit, invites, orders, prices] = await Promise.all([
    getOpsOverview(),
    listOpsUsers(),
    listOpsFeedback(),
    listOpsAudit(),
    listBetaInvites(),
    listBillingOrders(),
    listPriceVersions(),
  ]);
  return (
    <OpsConsole
      overview={overview}
      initialUsers={users}
      initialFeedback={feedback}
      audit={audit}
      initialInvites={invites}
      initialOrders={orders}
      initialPrices={prices}
      adminRole={membership.role}
      user={{
        name: user.name,
        email: user.email,
        workspaceHref:
          user.role === "recruiter" ? "/recruiters" : "/job-seekers",
      }}
    />
  );
}
