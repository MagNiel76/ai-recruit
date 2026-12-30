if (typeof window !== "undefined") {
  throw new Error(
    "账号信任服务模块不能在浏览器中运行。",
  );
}

import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

import {
  AuthServiceError,
  normalizeEmail,
  validateNewPassword,
} from "./auth";
import { query, withTransaction } from "./db";
import {
  EmailServiceError,
  isEmailDeliveryConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "./email";

const BCRYPT_ROUNDS = 12;
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;

type TokenPurpose = "verify_email" | "reset_password";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function invalidTokenError() {
  return new AuthServiceError(
    "INVALID_TOKEN",
    "链接无效或已过期，请重新申请。",
    400,
  );
}

async function issueAuthToken(
  userId: string,
  purpose: TokenPurpose,
  ttlMs: number,
) {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + ttlMs);
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE auth_tokens
       SET revoked_at = now()
       WHERE user_id = $1
         AND purpose = $2
         AND consumed_at IS NULL
         AND revoked_at IS NULL`,
      [userId, purpose],
    );
    await client.query(
      `INSERT INTO auth_tokens
         (user_id, purpose, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [userId, purpose, tokenHash, expiresAt],
    );
  });
  return { token, tokenHash, expiresAt };
}

async function revokeAuthToken(tokenHash: string) {
  await query(
    `UPDATE auth_tokens
     SET revoked_at = now()
     WHERE token_hash = $1
       AND consumed_at IS NULL
       AND revoked_at IS NULL`,
    [tokenHash],
  );
}

export async function sendVerificationEmailForUser({
  userId,
  email,
  emailVerifiedAt,
  origin,
}: {
  userId: string;
  email: string;
  emailVerifiedAt: string | null;
  origin: string;
}) {
  if (emailVerifiedAt) {
    return { sent: false, alreadyVerified: true };
  }
  if (!isEmailDeliveryConfigured()) {
    throw new EmailServiceError(
      "NOT_CONFIGURED",
      "邮件服务尚未配置，请联系管理员。",
    );
  }
  const issued = await issueAuthToken(userId, "verify_email", VERIFY_TTL_MS);
  try {
    await sendVerificationEmail({
      to: email,
      token: issued.token,
      origin,
    });
    return {
      sent: true,
      alreadyVerified: false,
      expiresAt: issued.expiresAt.toISOString(),
    };
  } catch (error) {
    await revokeAuthToken(issued.tokenHash).catch(() => undefined);
    throw error;
  }
}

export async function verifyEmailWithToken(token: string) {
  if (!TOKEN_PATTERN.test(token)) throw invalidTokenError();
  const tokenHash = hashToken(token);
  await withTransaction(async (client) => {
    const found = await client.query<{
      id: string;
      user_id: string;
    }>(
      `SELECT id, user_id
       FROM auth_tokens
       WHERE token_hash = $1
         AND purpose = 'verify_email'
         AND consumed_at IS NULL
         AND revoked_at IS NULL
         AND expires_at > now()
       FOR UPDATE`,
      [tokenHash],
    );
    const row = found.rows[0];
    if (!row) throw invalidTokenError();
    await client.query(
      "UPDATE auth_tokens SET consumed_at = now() WHERE id = $1",
      [row.id],
    );
    await client.query(
      `UPDATE users
       SET email_verified_at = COALESCE(email_verified_at, now()),
           updated_at = now()
       WHERE id = $1`,
      [row.user_id],
    );
  });
  return { verified: true };
}

export async function requestPasswordReset({
  email,
  origin,
}: {
  email: string;
  origin: string;
}) {
  const normalized = normalizeEmail(email);
  if (
    !normalized ||
    normalized.length > 320 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  ) {
    throw new AuthServiceError("INVALID_INPUT", "请输入有效的邮箱地址。", 400);
  }
  if (!isEmailDeliveryConfigured()) {
    throw new EmailServiceError(
      "NOT_CONFIGURED",
      "邮件服务尚未配置，请联系管理员。",
    );
  }
  const userResult = await query<{ id: string; email: string }>(
    `SELECT id, email FROM users
     WHERE lower(email) = lower($1)
     LIMIT 1`,
    [normalized],
  );
  const user = userResult.rows[0];
  if (!user) return { sent: false, userExists: false };

  const issued = await issueAuthToken(
    user.id,
    "reset_password",
    RESET_TTL_MS,
  );
  try {
    await sendPasswordResetEmail({
      to: user.email,
      token: issued.token,
      origin,
    });
    return { sent: true, userExists: true };
  } catch (error) {
    await revokeAuthToken(issued.tokenHash).catch(() => undefined);
    throw error;
  }
}

export async function resetPasswordWithToken({
  token,
  newPassword,
}: {
  token: string;
  newPassword: string;
}) {
  if (!TOKEN_PATTERN.test(token)) throw invalidTokenError();
  validateNewPassword(newPassword);
  const tokenHash = hashToken(token);
  const precheck = await query<{
    id: string;
    user_id: string;
  }>(
    `SELECT id, user_id
     FROM auth_tokens
     WHERE token_hash = $1
       AND purpose = 'reset_password'
       AND consumed_at IS NULL
       AND revoked_at IS NULL
       AND expires_at > now()
     LIMIT 1`,
    [tokenHash],
  );
  if (!precheck.rows[0]) throw invalidTokenError();
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await withTransaction(async (client) => {
    const found = await client.query<{
      id: string;
      user_id: string;
    }>(
      `SELECT id, user_id
       FROM auth_tokens
       WHERE token_hash = $1
         AND purpose = 'reset_password'
         AND consumed_at IS NULL
         AND revoked_at IS NULL
         AND expires_at > now()
       FOR UPDATE`,
      [tokenHash],
    );
    const row = found.rows[0];
    if (!row) throw invalidTokenError();
    const user = await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [row.user_id],
    );
    if (!user.rows[0]) throw invalidTokenError();
    await client.query(
      `UPDATE users
       SET password_hash = $1, updated_at = now()
       WHERE id = $2`,
      [passwordHash, row.user_id],
    );
    await client.query(
      "UPDATE auth_tokens SET consumed_at = now() WHERE id = $1",
      [row.id],
    );
    await client.query("DELETE FROM sessions WHERE user_id = $1", [
      row.user_id,
    ]);
    await client.query(
      `UPDATE auth_tokens
       SET revoked_at = now()
       WHERE user_id = $1
         AND purpose = 'reset_password'
         AND consumed_at IS NULL
         AND revoked_at IS NULL
         AND id <> $2`,
      [row.user_id, row.id],
    );
  });
  return { reset: true };
}
