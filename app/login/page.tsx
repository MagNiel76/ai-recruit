import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { getCurrentUser } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: "登录",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect(user.role === "recruiter" ? "/recruiters" : "/job-seekers");
  }
  const params = await searchParams;
  const nextPath = typeof params.next === "string" ? params.next : undefined;
  return <AuthForm mode="login" nextPath={nextPath} />;
}
