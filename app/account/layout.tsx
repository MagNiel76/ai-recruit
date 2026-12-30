import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { RouteLoading } from "@/components/workbench/route-loading";
import { getCurrentUser } from "@/lib/server/auth";

export default async function AccountLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <Suspense fallback={<RouteLoading label="正在加载账号与资料…" />}>
      {children}
    </Suspense>
  );
}
