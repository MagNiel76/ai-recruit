import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import pg from "pg";

export const BASE_URL = process.env.TEST_BASE_URL?.trim();
if (!BASE_URL) {
  throw new Error("测试需要 TEST_BASE_URL，不能默认指向任何正在使用的服务。");
}
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL?.trim();
if (!TEST_DATABASE_URL) {
  throw new Error("测试需要独立的 TEST_DATABASE_URL。");
}
const parsedTestDatabase = new URL(TEST_DATABASE_URL);
if (!/test/i.test(parsedTestDatabase.pathname)) {
  throw new Error("TEST_DATABASE_URL 的数据库名必须包含 test。");
}

export const RUN_ID = process.env.TEST_RUN_ID?.trim() ?? `manual-${Date.now()}`;
if (!/^[a-z0-9-]+$/i.test(RUN_ID)) {
  throw new Error("TEST_RUN_ID 格式不安全。");
}
export const TEST_PASSWORD = "QaPass!234567";
export const ROOT = process.cwd();
export const FIXTURES = path.join(ROOT, "tests", "fixtures");

export type TestUser = {
  id: string;
  email: string;
  password: string;
  role: "seeker" | "recruiter";
  cookie: string;
};

let requestCounter = 0;

export async function request(
  pathname: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
    origin?: "same" | "evil" | null;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
) {
  const {
    method = "GET",
    cookie,
    body,
    origin = method === "GET" ? null : "same",
    headers = {},
    timeoutMs = 60_000,
  } = options;
  requestCounter += 1;
  const finalHeaders = new Headers(headers);
  if (cookie) finalHeaders.set("Cookie", cookie);
  if (origin === "same") finalHeaders.set("Origin", BASE_URL!);
  else if (origin === "evil") finalHeaders.set("Origin", "http://evil.example");
  if (!finalHeaders.has("x-forwarded-for")) {
    finalHeaders.set("x-forwarded-for", `203.0.113.${(requestCounter % 50) + 10}`);
  }

  let finalBody: BodyInit | undefined;
  if (body instanceof FormData) {
    finalBody = body;
  } else if (body !== undefined) {
    finalHeaders.set("Content-Type", "application/json");
    finalBody = JSON.stringify(body);
  }

  try {
    const response = await fetch(`${BASE_URL}${pathname}`, {
      method,
      headers: finalHeaders,
      body: finalBody,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    let json: any = null;
    if ((response.headers.get("content-type") ?? "").includes("application/json")) {
      try {
        json = JSON.parse(bytes.toString("utf8"));
      } catch {
        json = null;
      }
    }
    return {
      status: response.status,
      headers: response.headers,
      json,
      text: bytes.toString("utf8"),
      bytes,
    };
  } catch (error) {
    return {
      status: 0,
      headers: new Headers(),
      json: null,
      text: "",
      bytes: Buffer.alloc(0),
      networkError: error instanceof Error ? error.message : String(error),
    };
  }
}

function sessionCookie(headers: Headers) {
  const cookies = headers.getSetCookie?.() ?? [];
  for (const cookie of cookies) {
    const pair = cookie.split(";")[0]?.trim();
    if (pair?.startsWith("ai_recruit_session=")) return pair;
  }
  return null;
}

export function testEmail(suffix: string, role: "seeker" | "recruiter") {
  return `qa+${RUN_ID}-${suffix}-${role}@qa.invalid`;
}

export async function registerTestUser(
  suffix: string,
  role: "seeker" | "recruiter",
  options: { email?: string; name?: string; inviteCode?: string } = {},
): Promise<TestUser> {
  const email = options.email ?? testEmail(suffix, role);
  const response = await request("/api/auth/register", {
    method: "POST",
    body: {
      email,
      password: TEST_PASSWORD,
      name: options.name ?? (role === "seeker" ? "测试求职者" : "测试招聘方"),
      role,
      title: role === "seeker" ? "数据分析师" : "招聘负责人",
      company: role === "recruiter" ? "测试招聘团队" : undefined,
      inviteCode: options.inviteCode,
      acceptTerms: true,
      acceptPrivacy: true,
      acceptAiProcessing: true,
    },
  });
  const cookie = sessionCookie(response.headers);
  if (
    response.status !== 201 ||
    !response.json?.ok ||
    !response.json?.user?.id ||
    !cookie
  ) {
    throw new Error(
      `注册测试账号失败（${response.status}）：${response.json?.error?.code ?? response.text.slice(0, 200)}`,
    );
  }
  return {
    id: response.json.user.id,
    email,
    password: TEST_PASSWORD,
    role,
    cookie,
  };
}

export async function uploadResume(
  role: "seeker" | "recruiter",
  cookie: string,
  fileName: "seeker_resume.docx" | "recruiter_resume.pdf" | "invalid.pdf",
) {
  const bytes = await fs.readFile(path.join(FIXTURES, fileName));
  const mime =
    fileName.endsWith(".docx")
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/pdf";
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: mime }), fileName);
  return request(
    role === "seeker" ? "/api/job-seekers/resumes" : "/api/recruiters/resumes/import",
    { method: "POST", cookie, body: form, timeoutMs: 120_000 },
  );
}

export async function cleanupTestUsers(
  users: Array<Pick<TestUser, "id" | "email">>,
) {
  if (users.length === 0) return;
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    const ids = [...new Set(users.map((user) => user.id))];
    const refs = ids.map((id) => createHash("sha256").update(id).digest("hex"));
    await client.query("BEGIN");
    await client.query("SET LOCAL app.allow_financial_delete = 'on'");
    await client.query(
      `DELETE FROM audit_logs
       WHERE actor_user_id = ANY($1::uuid[])
          OR target_id = ANY($2::text[])`,
      [ids, ids],
    );
    await client.query(
      `DELETE FROM ai_credit_transactions
       WHERE user_id = ANY($1::uuid[]) OR subject_ref = ANY($2::text[])`,
      [ids, refs],
    );
    await client.query(
      `DELETE FROM ai_quota_reservations
       WHERE user_id = ANY($1::uuid[]) OR subject_ref = ANY($2::text[])`,
      [ids, refs],
    );
    await client.query(
      `DELETE FROM ai_credit_lots
       WHERE user_id = ANY($1::uuid[]) OR subject_ref = ANY($2::text[])`,
      [ids, refs],
    );
    await client.query(
      `DELETE FROM feedback_submissions
       WHERE user_id = ANY($1::uuid[]) OR subject_ref = ANY($2::text[])`,
      [ids, refs],
    );
    await client.query(
      `DELETE FROM ai_budget_buckets
       WHERE scope = 'user' AND owner_key = ANY($1::text[])`,
      [refs],
    );
    await client.query("DELETE FROM ai_budget_buckets WHERE scope = 'global'");
    await client.query(
      `DELETE FROM beta_invites
       WHERE created_by = ANY($1::uuid[]) OR used_by_user_id = ANY($1::uuid[])`,
      [ids],
    );
    await client.query(
      `DELETE FROM billing_order_refunds
       WHERE user_id = ANY($1::uuid[])
          OR subject_ref = ANY($2::text[])
          OR order_id IN (
            SELECT id FROM billing_orders
            WHERE user_id = ANY($1::uuid[]) OR subject_ref = ANY($2::text[])
          )`,
      [ids, refs],
    );
    await client.query(
      `DELETE FROM billing_orders
       WHERE user_id = ANY($1::uuid[]) OR subject_ref = ANY($2::text[])`,
      [ids, refs],
    );
    // 测试库中的匿名漏斗事件没有账号归属，统一在受控测试清理阶段清空。
    await client.query("DELETE FROM product_events");
    await client.query(
      `DELETE FROM account_deletions WHERE subject_ref = ANY($1::text[])`,
      [refs],
    );
    await client.query("DELETE FROM rate_limit_buckets");
    const result = await client.query(
      `DELETE FROM users
       WHERE id = ANY($1::uuid[])
         AND email LIKE $2
       RETURNING id, email`,
      [ids, `qa+${RUN_ID}-%`],
    );
    await client.query("COMMIT");
    if (result.rowCount !== ids.length) {
      const removed = new Set(result.rows.map((row: { id: string }) => row.id));
      const missing = ids.filter((id) => !removed.has(id));
      console.warn(
        `清理时仍有 ${missing.length} 个本次测试账号未删除（可能已被测试主动注销）：${missing.join(", ")}`,
      );
    }
  } finally {
    await client.end();
  }
}
