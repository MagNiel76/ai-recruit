if (typeof window !== "undefined") {
  throw new Error("MFA 模块不能在浏览器中运行。");
}

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

import bcrypt from "bcryptjs";

import { query, withTransaction } from "./db";
import { ApiError } from "./http";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_SECONDS = 10 * 60;
const RECOVERY_CODE_COUNT = 8;

type MfaRow = {
  user_id: string;
  secret_ciphertext: string;
  enabled_at: Date | null;
  recovery_codes: string[];
  last_used_step: string | number | null;
  failed_attempts: number;
  locked_until: Date | null;
};

function encodeBase32(buffer: Buffer) {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(input: string) {
  const normalized = input.replace(/=+$/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const character of normalized) {
    const index = BASE32_ALPHABET.indexOf(character);
    if (index < 0) throw new ApiError("MFA_CONFIG_INVALID", "MFA 密钥格式无效。", 500);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function encryptionKey() {
  const configured = process.env.MFA_ENCRYPTION_KEY?.trim();
  if (configured) {
    return createHash("sha256").update(configured).digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new ApiError(
      "MFA_ENCRYPTION_KEY_MISSING",
      "生产环境未配置 MFA_ENCRYPTION_KEY，无法启用管理员二次认证。",
      503,
    );
  }
  return createHash("sha256")
    .update("ai-recruit-local-development-mfa-key-not-for-production")
    .digest();
}

function encryptSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${ciphertext.toString("base64url")}`;
}

function decryptSecret(ciphertext: string) {
  const [ivText, tagText, dataText] = ciphertext.split(".");
  if (!ivText || !tagText || !dataText) {
    throw new ApiError("MFA_CONFIG_INVALID", "MFA 密钥数据损坏。", 500);
  }
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      Buffer.from(ivText, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagText, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataText, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new ApiError("MFA_CONFIG_INVALID", "MFA 密钥数据无法解密。", 500);
  }
}

function totpCode(secret: string, step: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", decodeBase32(secret))
    .update(counter)
    .digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

function safeCodeEqual(expected: string, actual: string) {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

function matchingTotpStep(secret: string, code: string, at = Date.now()) {
  const currentStep = Math.floor(at / 1000 / TOTP_PERIOD_SECONDS);
  for (const step of [currentStep - 1, currentStep, currentStep + 1]) {
    if (safeCodeEqual(totpCode(secret, step), code)) return step;
  }
  return null;
}

function hashRecoveryCode(code: string) {
  return createHash("sha256")
    .update(code.replace(/[\s-]/g, "").toUpperCase())
    .digest("hex");
}

function generateRecoveryCodes() {
  const codes: string[] = [];
  for (let index = 0; index < RECOVERY_CODE_COUNT; index += 1) {
    const raw = randomBytes(5).toString("hex").toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
  }
  return codes;
}

function normalizeCode(value: unknown) {
  return typeof value === "string" ? value.replace(/\s/g, "").trim() : "";
}

export function isAdminMfaRequired() {
  const raw = process.env.ADMIN_MFA_REQUIRED?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return process.env.NODE_ENV === "production";
}

export async function getAdminMfaStatus(userId: string) {
  const result = await query<{ enabled: boolean; locked_until: Date | null }>(
    `SELECT enabled_at IS NOT NULL AS enabled, locked_until
     FROM admin_mfa_credentials
     WHERE user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
  return {
    enabled: Boolean(row?.enabled),
    locked: Boolean(row?.locked_until && new Date(row.locked_until).getTime() > Date.now()),
  };
}

async function requireCurrentPassword(userId: string, password: string) {
  if (!password || Buffer.byteLength(password, "utf8") > 72) {
    throw new ApiError("INVALID_CURRENT_PASSWORD", "当前密码不正确。", 400);
  }
  const result = await query<{ password_hash: string }>(
    "SELECT password_hash FROM users WHERE id = $1",
    [userId],
  );
  const row = result.rows[0];
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    throw new ApiError("INVALID_CURRENT_PASSWORD", "当前密码不正确。", 400);
  }
}

export async function startMfaEnrollment(userId: string, password: string) {
  await requireCurrentPassword(userId, password);
  const existing = await query<MfaRow>(
    "SELECT * FROM admin_mfa_credentials WHERE user_id = $1",
    [userId],
  );
  if (existing.rows[0]?.enabled_at) {
    throw new ApiError("MFA_ALREADY_ENABLED", "当前账号已启用 MFA。", 409);
  }
  const secret = encodeBase32(randomBytes(20));
  const ciphertext = encryptSecret(secret);
  await query(
    `INSERT INTO admin_mfa_credentials
       (user_id, secret_ciphertext, enabled_at, recovery_codes)
     VALUES ($1, $2, NULL, '[]'::jsonb)
     ON CONFLICT (user_id) DO UPDATE SET
       secret_ciphertext = EXCLUDED.secret_ciphertext,
       enabled_at = NULL,
       recovery_codes = '[]'::jsonb,
       failed_attempts = 0,
       locked_until = NULL,
       updated_at = now()`,
    [userId, ciphertext],
  );
  const user = await query<{ email: string }>(
    "SELECT email FROM users WHERE id = $1",
    [userId],
  );
  const email = user.rows[0]?.email ?? "admin";
  const issuer = encodeURIComponent("AI Recruit");
  const label = encodeURIComponent(`AI Recruit:${email}`);
  return {
    secret,
    otpauthUri: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`,
  };
}

export async function confirmMfaEnrollment(userId: string, codeInput: unknown) {
  const code = normalizeCode(codeInput);
  if (!/^\d{6}$/.test(code)) {
    throw new ApiError("MFA_CODE_INVALID", "请输入 6 位动态验证码。", 400);
  }
  const result = await withTransaction(async (client) => {
    const found = await client.query<MfaRow>(
      "SELECT * FROM admin_mfa_credentials WHERE user_id = $1 FOR UPDATE",
      [userId],
    );
    const row = found.rows[0];
    if (!row) {
      throw new ApiError("MFA_NOT_STARTED", "请先开始 MFA 设置。", 409);
    }
    if (row.enabled_at) {
      throw new ApiError("MFA_ALREADY_ENABLED", "当前账号已启用 MFA。", 409);
    }
    const secret = decryptSecret(row.secret_ciphertext);
    const step = matchingTotpStep(secret, code);
    if (step === null) {
      throw new ApiError("MFA_CODE_INVALID", "动态验证码不正确或已过期。", 400);
    }
    const recoveryCodes = generateRecoveryCodes();
    await client.query(
      `UPDATE admin_mfa_credentials
       SET enabled_at = now(), last_used_step = $1,
           recovery_codes = $2::jsonb, failed_attempts = 0,
           locked_until = NULL, updated_at = now()
       WHERE user_id = $3`,
      [step, JSON.stringify(recoveryCodes.map(hashRecoveryCode)), userId],
    );
    return recoveryCodes;
  });
  return { enabled: true, recoveryCodes: result };
}

export async function verifyMfaCode(userId: string, codeInput: unknown) {
  const code = normalizeCode(codeInput);
  if (!code) return { ok: false as const, reason: "missing" as const };
  return withTransaction(async (client) => {
    const found = await client.query<MfaRow>(
      "SELECT * FROM admin_mfa_credentials WHERE user_id = $1 FOR UPDATE",
      [userId],
    );
    const row = found.rows[0];
    if (!row || !row.enabled_at) {
      return { ok: false as const, reason: "not_enabled" as const };
    }
    if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
      return { ok: false as const, reason: "locked" as const };
    }
    const secret = decryptSecret(row.secret_ciphertext);
    const step = /^\d{6}$/.test(code)
      ? matchingTotpStep(secret, code)
      : null;
    const lastUsed = row.last_used_step === null ? null : Number(row.last_used_step);
    if (step !== null && (lastUsed === null || step > lastUsed)) {
      await client.query(
        `UPDATE admin_mfa_credentials
         SET last_used_step = $1, failed_attempts = 0,
             locked_until = NULL, updated_at = now()
         WHERE user_id = $2`,
        [step, userId],
      );
      return { ok: true as const, method: "totp" as const };
    }
    const recoveryHash = hashRecoveryCode(code);
    const remaining = (row.recovery_codes ?? []).filter((item) => item !== recoveryHash);
    if (remaining.length !== (row.recovery_codes ?? []).length) {
      await client.query(
        `UPDATE admin_mfa_credentials
         SET recovery_codes = $1::jsonb, failed_attempts = 0,
             locked_until = NULL, updated_at = now()
         WHERE user_id = $2`,
        [JSON.stringify(remaining), userId],
      );
      return { ok: true as const, method: "recovery" as const };
    }
    await client.query(
      `UPDATE admin_mfa_credentials
       SET failed_attempts = CASE
             WHEN failed_attempts + 1 >= $2 THEN 0 ELSE failed_attempts + 1 END,
           locked_until = CASE
             WHEN failed_attempts + 1 >= $2
               THEN now() + ($3 * interval '1 second')
             ELSE locked_until END,
           updated_at = now()
       WHERE user_id = $1`,
      [userId, MAX_FAILED_ATTEMPTS, LOCK_SECONDS],
    );
    return { ok: false as const, reason: "invalid" as const };
  });
}

export async function disableMfa(userId: string, password: string, codeInput: unknown) {
  await requireCurrentPassword(userId, password);
  const verified = await verifyMfaCode(userId, codeInput);
  if (!verified.ok) {
    if (verified.reason === "locked") {
      throw new ApiError("MFA_LOCKED", "验证失败次数过多，请稍后再试。", 429);
    }
    throw new ApiError("MFA_CODE_INVALID", "动态验证码或恢复码不正确。", 400);
  }
  await query("DELETE FROM admin_mfa_credentials WHERE user_id = $1", [userId]);
  return { enabled: false };
}
