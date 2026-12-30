import assert from "node:assert/strict";
import test from "node:test";

import { isEmailVerificationRequired } from "@/lib/server/consent";

test("生产环境默认强制邮箱验证，显式开关可以覆盖", () => {
  const env = process.env as Record<string, string | undefined>;
  const originalNodeEnv = env.NODE_ENV;
  const originalFlag = process.env.EMAIL_VERIFICATION_ENFORCED;
  try {
    delete process.env.EMAIL_VERIFICATION_ENFORCED;
    env.NODE_ENV = "production";
    assert.equal(isEmailVerificationRequired(), true);
    env.NODE_ENV = "development";
    assert.equal(isEmailVerificationRequired(), false);

    env.NODE_ENV = "production";
    process.env.EMAIL_VERIFICATION_ENFORCED = "false";
    assert.equal(isEmailVerificationRequired(), false);

    env.NODE_ENV = "development";
    process.env.EMAIL_VERIFICATION_ENFORCED = "true";
    assert.equal(isEmailVerificationRequired(), true);
  } finally {
    if (originalNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = originalNodeEnv;
    if (originalFlag === undefined) delete process.env.EMAIL_VERIFICATION_ENFORCED;
    else process.env.EMAIL_VERIFICATION_ENFORCED = originalFlag;
  }
});
