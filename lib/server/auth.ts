if (typeof window !== "undefined") {
  throw new Error(
    "认证模块不能在浏览器中运行，请只在服务端代码中引用。",
  );
}

import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";

import type { AuthUser, UserRole } from "@/lib/auth/types";
import { CONSENT_TYPES, LEGAL_VERSIONS } from "@/lib/legal/versions";
import {
  getConsentStatuses,
  isEmailVerificationRequired,
  type ConsentStatuses,
} from "./consent";
import { isBetaInviteRequired } from "./beta-policy";
import { getAdminMfaStatus, verifyMfaCode } from "./mfa";
import { recordProductEvent } from "./events";
import {
  DatabaseNotConfiguredError,
  isPgError,
  query,
  withTransaction,
} from "./db";

export const SESSION_COOKIE_NAME = "ai_recruit_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure:
    process.env.SESSION_COOKIE_SECURE === "false"
      ? false
      : process.env.NODE_ENV === "production",
  path: "/",
};

const BCRYPT_ROUNDS = 12;
// 用于账号不存在时执行一次等成本的 bcrypt 比较，降低登录时序枚举差异。
const DUMMY_PASSWORD_HASH =
  "$2b$12$F2OQvHUbgKnEH/UpocPMieG9ISEwm7DNe.mZeZTPVGBkWWvmJSiwW";

export class AuthServiceError extends Error {
  readonly code:
    | "INVALID_INPUT"
    | "EMAIL_TAKEN"
    | "INVALID_CREDENTIALS"
    | "INVALID_CURRENT_PASSWORD"
    | "INVALID_TOKEN"
    | "EMAIL_SERVICE_UNAVAILABLE"
    | "INVITE_REQUIRED"
    | "INVALID_INVITE"
    | "MFA_REQUIRED"
    | "MFA_INVALID"
    | "MFA_LOCKED"
    | "AUTH_FAILED";
  readonly status: number;

  constructor(
      code:
        | "INVALID_INPUT"
        | "EMAIL_TAKEN"
        | "INVALID_CREDENTIALS"
        | "INVALID_CURRENT_PASSWORD"
        | "INVALID_TOKEN"
        | "EMAIL_SERVICE_UNAVAILABLE"
        | "INVITE_REQUIRED"
        | "INVALID_INVITE"
        | "MFA_REQUIRED"
        | "MFA_INVALID"
        | "MFA_LOCKED"
        | "AUTH_FAILED",
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "AuthServiceError";
    this.code = code;
    this.status = status;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: UserRole;
  title: string | null;
  company: string | null;
  email_verified_at: Date | null;
};

type AuthUserRow = Omit<UserRow, "password_hash">;

type RegistrationInput = {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  title?: string | null;
  company?: string | null;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  acceptAiProcessing: boolean;
  inviteCode?: string | null;
};

function toIso(value: Date | string | null) {
  if (!value) return null;
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toAuthUser(
  row: AuthUserRow,
  consents: ConsentStatuses,
  emailVerificationRequired = isEmailVerificationRequired(),
): AuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    title: row.title,
    company: row.company,
    emailVerifiedAt: toIso(row.email_verified_at),
    emailVerificationRequired,
    termsAccepted: consents.termsAccepted,
    privacyAccepted: consents.privacyAccepted,
    aiConsentGranted: consents.aiConsentGranted,
  };
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function createSessionToken() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: createHash("sha256").update(token).digest("hex"),
    expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
  };
}

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeOptionalText(value: string | null | undefined) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function validateRegistration(input: RegistrationInput) {
  const email = normalizeEmail(input.email);
  if (
    !email ||
    email.length > 320 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "请输入有效的邮箱地址。",
      400,
    );
  }

  const name = input.name.trim();
  if (name.length < 1 || name.length > 50) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "姓名长度需为 1 到 50 个字符。",
      400,
    );
  }

  const passwordCharacters = Array.from(input.password).length;
  const passwordBytes = Buffer.byteLength(input.password, "utf8");
  if (passwordCharacters < 8 || passwordBytes > 72) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "密码至少需要 8 个字符，且不能超过 72 个字节。",
      400,
    );
  }

  if (input.role !== "seeker" && input.role !== "recruiter") {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "请选择求职者或招聘方身份。",
      400,
    );
  }

  const title = normalizeOptionalText(input.title);
  const company = normalizeOptionalText(input.company);
  if (title && title.length > 60) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "职位或求职方向不能超过 60 个字符。",
      400,
    );
  }
  if (company && company.length > 100) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "公司名称不能超过 100 个字符。",
      400,
    );
  }
  if (input.role === "recruiter" && !company) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "招聘方账号需要填写公司或团队名称。",
      400,
    );
  }
  if (
    input.acceptTerms !== true ||
    input.acceptPrivacy !== true ||
    input.acceptAiProcessing !== true
  ) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "注册前需要阅读并同意用户协议、隐私政策和 AI 数据处理授权。",
      400,
    );
  }

  return {
    email,
    name,
    password: input.password,
    role: input.role,
    title,
    company,
  };
}

export async function registerAccount(input: RegistrationInput) {
  const validated = validateRegistration(input);
  const inviteRequired = isBetaInviteRequired();
  const inviteCode =
    typeof input.inviteCode === "string" ? input.inviteCode.trim() : "";
  if (inviteRequired && !inviteCode) {
    throw new AuthServiceError(
      "INVITE_REQUIRED",
      "当前为邀请制内测，请填写邀请码后再注册。",
      403,
    );
  }
  const passwordHash = await bcrypt.hash(
    validated.password,
    BCRYPT_ROUNDS,
  );
  const session = createSessionToken();

  try {
    const user = await withTransaction(async (client) => {
      let inviteId: string | null = null;
      if (inviteRequired) {
        const inviteHash = createHash("sha256").update(inviteCode).digest("hex");
        const invite = await client.query<{
          id: string;
          email: string | null;
        }>(
          `SELECT id, email
           FROM beta_invites
           WHERE code_hash = $1
             AND status = 'active'
             AND (expires_at IS NULL OR expires_at > now())
           FOR UPDATE`,
          [inviteHash],
        );
        const inviteRow = invite.rows[0];
        if (
          !inviteRow ||
          (inviteRow.email &&
            inviteRow.email.trim().toLowerCase() !== validated.email.toLowerCase())
        ) {
          throw new AuthServiceError(
            "INVALID_INVITE",
            "邀请码无效、已使用、已过期或与邮箱不匹配。",
            403,
          );
        }
        inviteId = inviteRow.id;
      }
      const inserted = await client.query<UserRow>(
        `INSERT INTO users (email, password_hash, name, role, title, company)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, email, password_hash, name, role, title, company,
                   email_verified_at`,
        [
          validated.email,
          passwordHash,
          validated.name,
          validated.role,
          validated.title,
          validated.company,
        ],
      );
      const row = inserted.rows[0];
      await client.query(
        `INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, $3)`,
        [session.tokenHash, row.id, session.expiresAt],
      );
      for (const type of CONSENT_TYPES) {
        await client.query(
          `INSERT INTO user_consents (user_id, consent_type, document_version)
           VALUES ($1, $2, $3)`,
          [row.id, type, LEGAL_VERSIONS[type]],
        );
      }
      if (inviteId) {
        const consumed = await client.query<{ id: string }>(
          `UPDATE beta_invites
           SET status = 'used', used_at = now(), used_by_user_id = $1
           WHERE id = $2 AND status = 'active'
           RETURNING id`,
          [row.id, inviteId],
        );
        if (!consumed.rows[0]) {
          throw new AuthServiceError(
            "INVALID_INVITE",
            "邀请码已被使用，请向运营人员重新获取。",
            403,
          );
        }
      }
      return toAuthUser(
        row,
        {
          termsAccepted: true,
          privacyAccepted: true,
          aiConsentGranted: true,
        },
      );
    });

    await recordProductEvent("register_completed", {
      userId: user.id,
      role: user.role,
      properties: { hasInvite: Boolean(inviteCode) },
    });
    return { user, token: session.token };
  } catch (error) {
    if (isPgError(error, "23505")) {
      throw new AuthServiceError(
        "EMAIL_TAKEN",
        "该邮箱已注册，请直接登录或更换邮箱。",
        409,
      );
    }
    if (error instanceof DatabaseNotConfiguredError) throw error;
    throw error;
  }
}

export async function loginAccount(
  emailInput: string,
  password: string,
  mfaCode?: string | null,
) {
  const email = normalizeEmail(emailInput);
  if (!email || !password) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "请输入邮箱和密码。",
      400,
    );
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      "邮箱或密码不正确。",
      401,
    );
  }

  const result = await query<UserRow>(
    `SELECT id, email, password_hash, name, role, title, company, email_verified_at
     FROM users
     WHERE lower(email) = lower($1)
     LIMIT 1`,
    [email],
  );
  const row = result.rows[0];
  if (!row) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH).catch(() => false);
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      "邮箱或密码不正确。",
      401,
    );
  }

  const matched = await bcrypt.compare(password, row.password_hash);
  if (!matched) {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      "邮箱或密码不正确。",
      401,
    );
  }

  const admin = await query<{ role: string }>(
    `SELECT role
     FROM admin_memberships
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1`,
    [row.id],
  );
  if (admin.rows[0]) {
    const mfa = await getAdminMfaStatus(row.id);
    if (mfa.enabled) {
      const normalizedCode =
        typeof mfaCode === "string" ? mfaCode.trim() : "";
      if (!normalizedCode) {
        throw new AuthServiceError(
          "MFA_REQUIRED",
          "该管理员账号需要输入二次认证验证码。",
          401,
        );
      }
      const verified = await verifyMfaCode(row.id, normalizedCode);
      if (!verified.ok) {
        throw new AuthServiceError(
          verified.reason === "locked" ? "MFA_LOCKED" : "MFA_INVALID",
          verified.reason === "locked"
            ? "二次认证失败次数过多，请稍后再试。"
            : "二次认证验证码或恢复码不正确。",
          verified.reason === "locked" ? 429 : 401,
        );
      }
    }
  }

  const session = createSessionToken();
  await query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [session.tokenHash, row.id, session.expiresAt],
  );
  await recordProductEvent("login_completed", {
    userId: row.id,
    role: row.role,
  });

  return {
    user: toAuthUser(row, await getConsentStatuses(row.id)),
    token: session.token,
  };
}

export async function destroySession(token: string) {
  await query("DELETE FROM sessions WHERE token_hash = $1", [
    hashSessionToken(token),
  ]);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  let cookieStore;
  try {
    cookieStore = await cookies();
  } catch {
    return null;
  }
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const result = await query<AuthUserRow>(
    `SELECT u.id, u.email, u.name, u.role, u.title, u.company, u.email_verified_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()
     LIMIT 1`,
    [hashSessionToken(token)],
  );
  const row = result.rows[0];
  return row ? toAuthUser(row, await getConsentStatuses(row.id)) : null;
}

export function validateNewPassword(password: string) {
  const characters = Array.from(password).length;
  const bytes = Buffer.byteLength(password, "utf8");
  if (characters < 8 || bytes > 72) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "密码至少需要 8 个字符，且不能超过 72 个字节。",
      400,
    );
  }
}

export async function updateUserProfile(
  userId: string,
  role: UserRole,
  input: {
    name: string;
    title?: string | null;
    company?: string | null;
  },
): Promise<AuthUser> {
  const name = input.name.trim();
  if (name.length < 1 || name.length > 50) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "姓名长度需为 1 到 50 个字符。",
      400,
    );
  }
  const title = normalizeOptionalText(input.title);
  const company = normalizeOptionalText(input.company);
  if (title && title.length > 60) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "职位或求职方向不能超过 60 个字符。",
      400,
    );
  }
  if (company && company.length > 100) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "公司名称不能超过 100 个字符。",
      400,
    );
  }
  if (role === "recruiter" && !company) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "招聘方账号需要填写公司或团队名称。",
      400,
    );
  }

  const result = await query<AuthUserRow>(
    `UPDATE users
     SET name = $1,
         title = $2,
         company = CASE WHEN $3 = 'recruiter' THEN $4 ELSE company END,
         updated_at = now()
     WHERE id = $5
     RETURNING id, email, name, role, title, company, email_verified_at`,
    [name, title, role, company, userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new AuthServiceError("AUTH_FAILED", "账号不存在或已被删除。", 404);
  }
  return toAuthUser(row, await getConsentStatuses(row.id));
}

export async function changePassword({
  userId,
  currentPassword,
  newPassword,
  keepTokenHash,
}: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  keepTokenHash: string | null;
}) {
  if (!currentPassword || !newPassword) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "请填写当前密码和新密码。",
      400,
    );
  }
  if (Buffer.byteLength(currentPassword, "utf8") > 72) {
    throw new AuthServiceError(
      "INVALID_CURRENT_PASSWORD",
      "当前密码不正确。",
      400,
    );
  }
  validateNewPassword(newPassword);
  if (currentPassword === newPassword) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "新密码不能与当前密码相同。",
      400,
    );
  }

  await withTransaction(async (client) => {
    const found = await client.query<{
      password_hash: string;
      role: UserRole;
      email: string;
    }>(
      "SELECT password_hash, role, email FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );
    const row = found.rows[0];
    if (!row) {
      throw new AuthServiceError(
        "AUTH_FAILED",
        "账号不存在或已被删除。",
        404,
      );
    }
    const matched = await bcrypt.compare(currentPassword, row.password_hash);
    if (!matched) {
      throw new AuthServiceError(
        "INVALID_CURRENT_PASSWORD",
        "当前密码不正确。",
        400,
      );
    }
    const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await client.query(
      "UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2",
      [newHash, userId],
    );
    if (keepTokenHash) {
      await client.query(
        "DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2",
        [userId, keepTokenHash],
      );
    } else {
      await client.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    }
  });
}

export async function deleteUserAccount(userId: string, password: string) {
  if (!password) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "请输入当前密码以确认注销账号。",
      400,
    );
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new AuthServiceError(
      "INVALID_CURRENT_PASSWORD",
      "密码不正确，账号未删除。",
      400,
    );
  }

  await withTransaction(async (client) => {
    const found = await client.query<{ password_hash: string; role: UserRole }>(
      "SELECT password_hash, role FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );
    const row = found.rows[0];
    if (!row) {
      throw new AuthServiceError(
        "AUTH_FAILED",
        "账号不存在或已被删除。",
        404,
      );
    }
    const matched = await bcrypt.compare(password, row.password_hash);
    if (!matched) {
      throw new AuthServiceError(
        "INVALID_CURRENT_PASSWORD",
        "密码不正确，账号未删除。",
        400,
      );
    }
    const subject = createHash("sha256").update(userId).digest("hex");
    const counts = await client.query<{
      orders: number;
      transactions: number;
      audit_logs: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM billing_orders WHERE user_id = $1) AS orders,
         (SELECT count(*)::int FROM ai_credit_transactions WHERE user_id = $1) AS transactions,
         (SELECT count(*)::int FROM audit_logs
          WHERE actor_user_id = $1 OR target_id = $2) AS audit_logs`,
      [userId, userId],
    );
    await client.query(
      `INSERT INTO account_deletions
         (subject_ref, role, retained_orders, retained_credit_transactions,
          retained_audit_logs)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        subject,
        row.role,
        counts.rows[0]?.orders ?? 0,
        counts.rows[0]?.transactions ?? 0,
        counts.rows[0]?.audit_logs ?? 0,
      ],
    );
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type, target_id, metadata
       )
       VALUES (NULL, $2, $3, 'account.delete', 'user', $1::text, $4::jsonb)`,
      [
        userId,
        subject,
        row.role,
        JSON.stringify({
          retainedOrders: counts.rows[0]?.orders ?? 0,
          retainedCreditTransactions: counts.rows[0]?.transactions ?? 0,
          retainedAuditLogs: counts.rows[0]?.audit_logs ?? 0,
        }),
      ],
    );
    // 反馈正文不是法定义务留存项，注销时随个人业务数据删除；
    // 财务订单、点数流水与审计仅保留去标识化记录。
    await client.query(
      "DELETE FROM feedback_submissions WHERE user_id = $1",
      [userId],
    );
    await client.query("SET LOCAL app.allow_account_deletion = 'on'");
    await client.query("DELETE FROM users WHERE id = $1", [userId]);
  });
}
