import assert from "node:assert/strict";
import test from "node:test";

import { parseModelPriceTable } from "@/lib/server/ai-pricing";
import { parseModelJson } from "@/lib/server/json-output";

test("模型 JSON 解析支持纯 JSON、代码围栏与前后说明文字", () => {
  assert.deepEqual(parseModelJson('{"ok":true,"items":[1,2]}'), {
    ok: true,
    items: [1, 2],
  });
  assert.deepEqual(
    parseModelJson('```json\n{"ok":true}\n```'),
    { ok: true },
  );
  assert.deepEqual(
    parseModelJson('说明文字\n{"ok":true,"nested":{"a":"} not end"}}\n结束'),
    { ok: true, nested: { a: "} not end" } },
  );
  assert.deepEqual(parseModelJson('\uFEFF\u200B[1,{"ok":true}]'), [
    1,
    { ok: true },
  ]);
});

test("模型 JSON 解析不补全截断或非法的核心结构", () => {
  assert.equal(parseModelJson('{"ok":true'), undefined);
  assert.equal(parseModelJson("not json at all"), undefined);
  assert.equal(parseModelJson('{"ok": true,}'), undefined);
  assert.equal(parseModelJson(""), undefined);
});

test("价格表必须同时包含两个模型与六个非负价格", () => {
  const valid = {
    "deepseek-flash": {
      cachedInput: { peak: 0.04, offPeak: 0.02 },
      uncachedInput: { peak: 2, offPeak: 1 },
      output: { peak: 8, offPeak: 4 },
    },
    "deepseek-v4-pro": {
      cachedInput: { peak: 0.3, offPeak: 0.15 },
      uncachedInput: { peak: 9, offPeak: 4.5 },
      output: { peak: 27, offPeak: 13.5 },
    },
  };
  assert.ok(parseModelPriceTable(valid));
  assert.equal(parseModelPriceTable({ "deepseek-flash": valid["deepseek-flash"] }), null);
  assert.equal(
    parseModelPriceTable({
      ...valid,
      "deepseek-flash": {
        ...valid["deepseek-flash"],
        output: { peak: -1, offPeak: 4 },
      },
    }),
    null,
  );
});
