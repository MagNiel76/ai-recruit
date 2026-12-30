import assert from "node:assert/strict";
import test from "node:test";

import { request } from "../helpers/api";

test("健康检查不泄露密钥，并带有请求标识", async () => {
  const response = await request("/api/health", {
    headers: { "x-request-id": "11111111-1111-4111-8111-111111111111" },
  });
  assert.equal(response.status, 200);
  assert.equal(response.json?.ok, true);
  assert.equal(response.json?.database, "ok");
  assert.equal(
    response.headers.get("x-request-id"),
    "11111111-1111-4111-8111-111111111111",
  );
  assert.equal(response.json?.DEEPSEEK_API_KEY, undefined);
  assert.equal(response.json?.DATABASE_URL, undefined);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("超大 JSON 请求在进入路由前被拒绝", async () => {
  const response = await request("/api/feedback", {
    method: "POST",
    body: {
      category: "other",
      message: "x".repeat(600 * 1024),
    },
  });
  assert.equal(response.status, 413);
  assert.equal(response.json?.error?.code, "PAYLOAD_TOO_LARGE");
});

test("未认证的运营接口与受保护页面不可访问", async () => {
  const ops = await request("/api/ops/users");
  assert.equal(ops.status, 401);
  const account = await request("/account");
  assert.equal(account.status, 307);
  assert.equal(account.headers.get("location"), "/login");
  const opsPage = await request("/ops");
  assert.equal(opsPage.status, 307);
  assert.match(opsPage.headers.get("location") ?? "", /^\/login/);
});
