if (typeof window !== "undefined") {
  throw new Error("管理员模块不能在浏览器中运行。");
}

import type { AuthUser } from "@/lib/auth/types";
import { query } from "./db";
import { ApiError, requireApiUser } from "./http";
import { getAdminMfaStatus, isAdminMfaRequired } from "./mfa";

export type AdminRole = "owner" | "admin" | "support";

export type AdminMembership = {
  id: string;
  role: AdminRole;
  status: "active" | "suspended";
};

export async function getAdminMembership(userId: string) {
  const result = await query<{
    id: string;
    role: AdminRole;
    status: "active" | "suspended";
  }>(
    `SELECT id, role, status
     FROM admin_memberships
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1`,
    [userId],
  );
  return result.rows[0] ?? null;
}

export async function requireAdminUser(
  allowedRoles: AdminRole[] = ["owner", "admin", "support"],
  options: { requireMfa?: boolean } = {},
): Promise<{ user: AuthUser; membership: AdminMembership }> {
  const user = await requireApiUser();
  const membership = await getAdminMembership(user.id);
  if (!membership) {
    throw new ApiError(
      "ADMIN_FORBIDDEN",
      "当前账号没有运营后台权限。",
      403,
    );
  }
  if (!allowedRoles.includes(membership.role)) {
    throw new ApiError(
      "ADMIN_FORBIDDEN",
      "当前运营角色不能执行这项操作。",
      403,
    );
  }
  if (options.requireMfa) {
    const mfa = await getAdminMfaStatus(user.id);
    if (!mfa.enabled && isAdminMfaRequired()) {
      throw new ApiError(
        "MFA_SETUP_REQUIRED",
        "当前环境要求管理员先启用二次认证（MFA）后才能执行敏感操作。",
        403,
      );
    }
  }
  return { user, membership };
}

export function canWriteOps(role: AdminRole) {
  return role === "owner" || role === "admin";
}
