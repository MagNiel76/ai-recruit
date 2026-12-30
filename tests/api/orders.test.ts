import assert from "node:assert/strict";
import test, { after } from "node:test";

import pg from "pg";

import {
  TEST_DATABASE_URL,
  cleanupTestUsers,
  registerTestUser,
  request,
  type TestUser,
} from "../helpers/api";

const users: TestUser[] = [];

after(async () => {
  await cleanupTestUsers(users);
});

test("人工订单：创建、确认到账、入账点数、退款与审计形成闭环", async () => {
  const [admin, user] = await Promise.all([
    registerTestUser("order-admin", "seeker"),
    registerTestUser("order-user", "seeker"),
  ]);
  users.push(admin, user);
  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  try {
    await db.query(
      `INSERT INTO admin_memberships (user_id, role, status)
       VALUES ($1, 'owner', 'active')
       ON CONFLICT (user_id) DO UPDATE SET role = 'owner', status = 'active'`,
      [admin.id],
    );
  } finally {
    await db.end();
  }

  const forbidden = await request("/api/ops/orders", {
    method: "POST",
    cookie: user.cookie,
    body: { userId: user.id, points: 10, amountCents: 1000 },
  });
  assert.equal(forbidden.status, 403);

  const created = await request("/api/ops/orders", {
    method: "POST",
    cookie: admin.cookie,
    body: {
      userId: user.id,
      points: 10,
      amountCents: 1000,
      note: "银行转账测试订单",
    },
  });
  assert.equal(created.status, 201);
  const orderId = created.json?.data?.id as string;
  assert.ok(orderId);
  assert.equal(created.json?.data?.status, "pending_payment");
  assert.equal(created.json?.data?.points, 10);

  const confirmed = await request("/api/ops/orders", {
    method: "PATCH",
    cookie: admin.cookie,
    body: {
      id: orderId,
      action: "confirm",
      paymentRef: "BANK-TEST-001",
    },
  });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.json?.data?.status, "paid");
  assert.equal(confirmed.json?.data?.paymentRef, "BANK-TEST-001");

  const confirmAgain = await request("/api/ops/orders", {
    method: "PATCH",
    cookie: admin.cookie,
    body: { id: orderId, action: "confirm", paymentRef: "BANK-TEST-001" },
  });
  assert.equal(confirmAgain.status, 409);

  const wallet = await request("/api/account/commercial", {
    cookie: user.cookie,
  });
  assert.equal(wallet.status, 200);
  assert.equal(wallet.json?.data?.balance, 50);

  const second = await request("/api/ops/orders", {
    method: "POST",
    cookie: admin.cookie,
    body: { userId: user.id, points: 5, amountCents: 500 },
  });
  assert.equal(second.status, 201);
  const secondId = second.json?.data?.id as string;
  const secondConfirmed = await request("/api/ops/orders", {
    method: "PATCH",
    cookie: admin.cookie,
    body: { id: secondId, action: "confirm", paymentRef: "BANK-TEST-002" },
  });
  assert.equal(secondConfirmed.status, 200);
  assert.equal(
    (await request("/api/account/commercial", { cookie: user.cookie })).json?.data
      ?.balance,
    55,
  );

  const refunded = await request("/api/ops/orders", {
    method: "PATCH",
    cookie: admin.cookie,
    body: { id: secondId, action: "refund", reason: "客户在未使用前申请退款" },
  });
  assert.equal(refunded.status, 200);
  assert.equal(refunded.json?.data?.status, "refunded");
  assert.equal(
    (await request("/api/account/commercial", { cookie: user.cookie })).json?.data
      ?.balance,
    50,
  );

  const orders = await request("/api/ops/orders", { cookie: admin.cookie });
  assert.equal(orders.status, 200);
  assert.ok(
    orders.json.data.some(
      (order: { id: string; status: string }) =>
        order.id === secondId && order.status === "refunded",
    ),
  );
});

test("人工订单：取消、支付失败、幂等部分退款与冲正", async () => {
  const [admin, user] = await Promise.all([
    registerTestUser("order-ops-admin", "seeker"),
    registerTestUser("order-ops-user", "seeker"),
  ]);
  users.push(admin, user);
  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  try {
    await db.query(
      `INSERT INTO admin_memberships (user_id, role, status)
       VALUES ($1, 'owner', 'active')
       ON CONFLICT (user_id) DO UPDATE SET role = 'owner', status = 'active'`,
      [admin.id],
    );

    const createOrder = async (points: number, amountCents: number) => {
      const response = await request("/api/ops/orders", {
        method: "POST",
        cookie: admin.cookie,
        body: { userId: user.id, points, amountCents },
      });
      assert.equal(response.status, 201);
      return response.json?.data?.id as string;
    };
    const cancelId = await createOrder(1, 100);
    const cancelled = await request("/api/ops/orders", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { id: cancelId, action: "cancel", reason: "用户取消线下转账" },
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json?.data?.status, "cancelled");

    const failId = await createOrder(1, 100);
    const failed = await request("/api/ops/orders", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { id: failId, action: "fail", reason: "线下转账失败" },
    });
    assert.equal(failed.status, 200);
    assert.equal(failed.json?.data?.status, "failed");

    const orderId = await createOrder(10, 1000);
    const confirmed = await request("/api/ops/orders", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { id: orderId, action: "confirm", paymentRef: "BANK-OPS-001" },
    });
    assert.equal(confirmed.status, 200);
    const beforeBalance = await request("/api/account/commercial", {
      cookie: user.cookie,
    });
    assert.equal(beforeBalance.json?.data?.balance, 50);

    const partialBody = {
      id: orderId,
      action: "refund",
      reason: "部分未使用点数退款",
      points: 3,
      amountCents: 300,
      idempotencyKey: `partial-${Date.now()}`,
    };
    const partial = await request("/api/ops/orders", {
      method: "PATCH",
      cookie: admin.cookie,
      body: partialBody,
    });
    assert.equal(partial.status, 200);
    assert.equal(partial.json?.data?.status, "partially_refunded");
    assert.equal(partial.json?.data?.refundedPoints, 3);
    assert.equal(partial.json?.data?.refundedAmountCents, 300);
    assert.equal(
      (await request("/api/account/commercial", { cookie: user.cookie })).json
        ?.data?.balance,
      47,
    );

    const duplicate = await request("/api/ops/orders", {
      method: "PATCH",
      cookie: admin.cookie,
      body: partialBody,
    });
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.json?.data?.refundedPoints, 3);
    assert.equal(
      (await request("/api/account/commercial", { cookie: user.cookie })).json
        ?.data?.balance,
      47,
    );

    const tooMuch = await request("/api/ops/orders", {
      method: "PATCH",
      cookie: admin.cookie,
      body: {
        id: orderId,
        action: "refund",
        reason: "超额退款必须被拒绝",
        points: 8,
        amountCents: 800,
      },
    });
    assert.equal(tooMuch.status, 400);
    assert.equal(tooMuch.json?.error?.code, "ORDER_REFUND_AMOUNT_INVALID");

    const reversed = await request("/api/ops/orders", {
      method: "PATCH",
      cookie: admin.cookie,
      body: {
        id: orderId,
        action: "reverse",
        reason: "财务冲正剩余点数与金额",
        idempotencyKey: `reverse-${Date.now()}`,
      },
    });
    assert.equal(reversed.status, 200);
    assert.equal(reversed.json?.data?.status, "refunded");
    assert.equal(reversed.json?.data?.refundedPoints, 10);
    assert.equal(reversed.json?.data?.refundedAmountCents, 1000);
    assert.equal(
      (await request("/api/account/commercial", { cookie: user.cookie })).json
        ?.data?.balance,
      40,
    );

    const audit = await db.query<{ action: string }>(
      `SELECT action FROM audit_logs
       WHERE target_id = ANY($1::text[])
       ORDER BY created_at`,
      [[cancelId, failId, orderId]],
    );
    const actions = audit.rows.map((row) => row.action);
    for (const expected of [
      "order.cancel",
      "order.fail",
      "order.refund",
      "order.reversal",
    ]) {
      assert.ok(actions.includes(expected), `缺少审计动作 ${expected}`);
    }
  } finally {
    await db.end();
  }
});
