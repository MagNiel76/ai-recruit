if (typeof window !== "undefined") {
  throw new Error(
    "页面权限模块不能在浏览器中运行。",
  );
}

import { redirect } from "next/navigation";

import type { AuthUser, UserRole } from "@/lib/auth/types";
import { getCurrentUser } from "./auth";

export async function requirePageUser(role: UserRole): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== role) {
    redirect(user.role === "recruiter" ? "/recruiters" : "/job-seekers");
  }
  return user;
}
