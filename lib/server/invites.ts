if (typeof window !== "undefined") {
  throw new Error("邀请码模块不能在浏览器中运行。");
}

import { createHash, randomBytes, randomUUID } from "node:crypto";

import { ApiError } from "./http";
import { query } from "./db";

export type BetaInviteRow = {
  id: string;
  codePrefix: string;
  email: string | null;
  status: "active" | "used" | "revoked" | "expired";
  expiresAt: string | null;
  usedAt: string | null;
  note: string | null;
  createdAt: string;
};

function hashInviteCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export async function createBetaInvite({
  email,
  expiresInDays = 14,
  note,
  createdBy,
}: {
  email?: string | null;
  expiresInDays?: number;
  note?: string | null;
  createdBy: string;
}) {
  const normalizedEmail = email?.trim().toLowerCase() || null;
  if (
    normalizedEmail &&
    (normalizedEmail.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
  ) {
    throw new ApiError("INVALID_REQUEST", "邀请邮箱格式不正确。", 400);
  }
  const days =
    Number.isFinite(expiresInDays) && expiresInDays > 0
      ? Math.min(90, Math.max(1, Math.trunc(expiresInDays)))
      : 14;
  const code = randomBytes(9).toString("base64url");
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const id = randomUUID();
  await query(
    `INSERT INTO beta_invites (
       id, code_hash, code_prefix, email, status, expires_at, created_by, note
     )
     VALUES ($1, $2, $3, $4, 'active', $5, $6, $7)`,
    [
      id,
      hashInviteCode(code),
      code.slice(0, 4),
      normalizedEmail,
      expiresAt.toISOString(),
      createdBy,
      note?.trim().slice(0, 300) || null,
    ],
  );
  return {
    id,
    code,
    codePrefix: code.slice(0, 4),
    email: normalizedEmail,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function createBetaInviteBatch({
  emails,
  count,
  expiresInDays = 14,
  note,
  createdBy,
}: {
  emails?: string[];
  count?: number;
  expiresInDays?: number;
  note?: string | null;
  createdBy: string;
}) {
  const normalizedEmails = (emails ?? [])
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (normalizedEmails.length > 100) {
    throw new ApiError("INVALID_REQUEST", "单次最多批量创建 100 个邀请码。", 400);
  }
  const requestedCount = normalizedEmails.length
    ? normalizedEmails.length
    : Math.trunc(count ?? 1);
  if (!Number.isFinite(requestedCount) || requestedCount < 1 || requestedCount > 100) {
    throw new ApiError("INVALID_REQUEST", "批量数量需为 1 到 100。", 400);
  }
  const created = [];
  for (let index = 0; index < requestedCount; index += 1) {
    created.push(
      await createBetaInvite({
        email: normalizedEmails[index] ?? null,
        expiresInDays,
        note: note?.trim().slice(0, 300) || null,
        createdBy,
      }),
    );
  }
  return created;
}

export async function listBetaInvites(limit = 50): Promise<BetaInviteRow[]> {
  const result = await query<{
    id: string;
    code_prefix: string;
    email: string | null;
    status: BetaInviteRow["status"];
    expires_at: Date | null;
    used_at: Date | null;
    note: string | null;
    created_at: Date;
  }>(
    `SELECT id, code_prefix, email, status, expires_at, used_at, note, created_at
     FROM beta_invites
     ORDER BY created_at DESC
     LIMIT $1`,
    [Math.min(100, Math.max(1, limit))],
  );
  return result.rows.map((row) => ({
    id: row.id,
    codePrefix: row.code_prefix,
    email: row.email,
    status: row.status,
    expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
    usedAt: row.used_at ? row.used_at.toISOString() : null,
    note: row.note,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function revokeBetaInvite(id: string) {
  const result = await query<{ id: string }>(
    `UPDATE beta_invites
     SET status = 'revoked'
     WHERE id = $1 AND status = 'active'
     RETURNING id`,
    [id],
  );
  if (!result.rows[0]) {
    throw new ApiError("NOT_FOUND", "邀请码不存在或已经不能撤销。", 404);
  }
}
