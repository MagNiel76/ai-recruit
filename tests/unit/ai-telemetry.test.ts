import assert from "node:assert/strict";
import test from "node:test";

import {
  captureAiCompletion,
  runAiOperation,
  type AiAttemptRecord,
} from "@/lib/server/ai-telemetry";

function serviceError(name: string, code: string, status?: number) {
  return Object.assign(new Error(code), { name, code, status });
}

test("成功调用记录 Token、模型、延迟与估算费用", async () => {
  const records: AiAttemptRecord[] = [];
  let ticks = 100;
  const result = await runAiOperation(
    {
      ownerId: "00000000-0000-4000-8000-000000000001",
      feature: "seeker_resume_diagnosis",
    },
    async () => {
      captureAiCompletion({
        usage: {
          promptTokens: 1_000,
          completionTokens: 500,
          totalTokens: 1_500,
          cachedTokens: 200,
        },
        usageAvailable: true,
        model: "deepseek-flash",
        finishReason: "stop",
      });
      return "ok";
    },
    {
      recordAttempt: async (record) => {
        records.push(record);
      },
      wait: async () => undefined,
      now: () => (ticks += 25),
    },
  );
  assert.equal(result, "ok");
  assert.equal(records.length, 1);
  const record = records[0]!;
  assert.equal(record.status, "success");
  assert.equal(record.attemptNo, 1);
  assert.equal(record.usagePresent, true);
  assert.equal(record.totalTokens, 1_500);
  assert.equal(record.cachedTokens, 200);
  assert.ok(record.estimatedCostCny !== null && record.estimatedCostCny > 0);
  assert.equal(record.priceVersion, "deepseek-cny-2026-12-29");
  assert.equal(record.finishReason, "stop");
});

test("输出结构校验失败最多自动重试一次，并记录两次尝试", async () => {
  const records: AiAttemptRecord[] = [];
  let calls = 0;
  let waits = 0;
  const result = await runAiOperation(
    {
      ownerId: "00000000-0000-4000-8000-000000000001",
      feature: "resume_optimization",
    },
    async () => {
      calls += 1;
      if (calls === 1) {
        throw serviceError("ResumeOptimizerServiceError", "INVALID_OUTPUT");
      }
      return "valid-result";
    },
    {
      recordAttempt: async (record) => {
        records.push(record);
      },
      wait: async () => {
        waits += 1;
      },
      now: () => 1000,
    },
  );
  assert.equal(result, "valid-result");
  assert.equal(calls, 2);
  assert.equal(waits, 1);
  assert.equal(records.length, 2);
  assert.equal(records[0]?.status, "validation_failed");
  assert.equal(records[0]?.errorCode, "INVALID_OUTPUT");
  assert.equal(records[1]?.status, "success");
  assert.equal(records[0]?.requestId, records[1]?.requestId);
});

test("余额不足与输出截断不自动重试", async () => {
  const records: AiAttemptRecord[] = [];
  let calls = 0;
  await assert.rejects(
    () =>
      runAiOperation(
        {
          ownerId: "00000000-0000-4000-8000-000000000001",
          feature: "recruiter_match",
        },
        async () => {
          calls += 1;
          throw serviceError("DeepSeekError", "INSUFFICIENT_BALANCE", 402);
        },
        {
          recordAttempt: async (record) => {
            records.push(record);
          },
          wait: async () => undefined,
          now: () => 1000,
        },
      ),
    /INSUFFICIENT_BALANCE/,
  );
  assert.equal(calls, 1);
  assert.equal(records.length, 1);
  assert.equal(records[0]?.status, "upstream_error");

  const incompleteRecords: AiAttemptRecord[] = [];
  let incompleteCalls = 0;
  await assert.rejects(
    () =>
      runAiOperation(
        {
          ownerId: "00000000-0000-4000-8000-000000000001",
          feature: "jd_analysis",
        },
        async () => {
          incompleteCalls += 1;
          throw serviceError("JdAnalysisServiceError", "INCOMPLETE_OUTPUT");
        },
        {
          recordAttempt: async (record) => {
            incompleteRecords.push(record);
          },
          wait: async () => undefined,
          now: () => 1000,
        },
      ),
    /INCOMPLETE_OUTPUT/,
  );
  assert.equal(incompleteCalls, 1);
  assert.equal(incompleteRecords[0]?.status, "incomplete");
});

test("可恢复的上游 503 重试一次，第二次仍失败则抛出", async () => {
  const records: AiAttemptRecord[] = [];
  let calls = 0;
  await assert.rejects(
    () =>
      runAiOperation(
        {
          ownerId: "00000000-0000-4000-8000-000000000001",
          feature: "seeker_match",
        },
        async () => {
          calls += 1;
          throw serviceError("DeepSeekError", "SERVER_ERROR", 503);
        },
        {
          recordAttempt: async (record) => {
            records.push(record);
          },
          wait: async () => undefined,
          now: () => 1000,
        },
      ),
    /SERVER_ERROR/,
  );
  assert.equal(calls, 2);
  assert.equal(records.length, 2);
  assert.deepEqual(
    records.map((record) => record.status),
    ["upstream_error", "upstream_error"],
  );
});
