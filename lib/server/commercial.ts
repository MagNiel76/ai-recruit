if (typeof window !== "undefined") {
  throw new Error("商业化模块不能在浏览器中运行。");
}

import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import type { AiFeature } from "@/lib/ai/features";
import type { UserRole } from "@/lib/auth/types";
import { ApiError } from "./http";
import { isPgError, query, withTransaction } from "./db";
import { runWithAiOutputLimit } from "./ai-limits";
import { recordProductEvent } from "./events";

export type BillingMode = "off" | "shadow" | "enforce";

type PlanRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  audience: "all" | "seeker" | "recruiter";
  price_cents: number;
  billing_period_days: number | null;
  monthly_points: number;
  status: "active" | "inactive";
  is_default: boolean;
};

type FeaturePriceRow = {
  feature_code: AiFeature;
  points: number;
  version: string;
  max_output_tokens: number;
  max_estimated_cost_cny: string | number;
};

type CreditLotRow = {
  id: string;
  points_remaining: number;
};

type ReservationRow = {
  id: string;
  request_id: string;
  user_id: string | null;
  subject_ref: string;
  billing_mode: BillingMode;
  feature_code: string;
  points: number;
  reserved_cost_cny: string | number;
  status: "reserved" | "settled" | "released" | "expired";
  created_at: Date;
  expires_at: Date;
};

export type CommercialPlan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  audience: PlanRow["audience"];
  priceCents: number;
  billingPeriodDays: number | null;
  monthlyPoints: number;
  isDefault: boolean;
};

export type CommercialAccount = {
  billingMode: BillingMode;
  plan: CommercialPlan;
  balance: number;
  activeLots: number;
  expiringSoonPoints: number;
  recentTransactions: Array<{
    id: string;
    type: string;
    pointsDelta: number;
    featureCode: string | null;
    note: string | null;
    createdAt: string;
  }>;
  featurePrices: Array<{
    featureCode: AiFeature;
    points: number;
    version: string;
  }>;
};

export type StartedAiCharge = {
  reservationId: string;
  requestId: string;
  feature: AiFeature;
  mode: BillingMode;
  points: number;
  subjectRef: string;
  bucketDate: string;
  maxOutputTokens: number | null;
};

const DEFAULT_GLOBAL_DAILY_BUDGET_CNY = 50;
const DEFAULT_USER_DAILY_BUDGET_CNY = 5;
const FREE_TRIAL_PLAN_CODE = "beta_trial";

export function getBillingMode(): BillingMode {
  const raw = process.env.BILLING_MODE?.trim().toLowerCase();
  if (raw === "off" || raw === "shadow" || raw === "enforce") return raw;
  return "enforce";
}

function readPositiveEnv(name: string, fallback: number) {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getDailyBudgetLimits() {
  return {
    globalCny: readPositiveEnv(
      "AI_GLOBAL_DAILY_BUDGET_CNY",
      DEFAULT_GLOBAL_DAILY_BUDGET_CNY,
    ),
    userCny: readPositiveEnv(
      "AI_USER_DAILY_BUDGET_CNY",
      DEFAULT_USER_DAILY_BUDGET_CNY,
    ),
  };
}

function toNumber(value: string | number | null | undefined) {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toIso(value: Date | string) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function subjectRef(userId: string) {
  return createHash("sha256").update(userId).digest("hex");
}

function chinaDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function chinaMonthWindow(date: Date) {
  const monthKey = chinaDateKey(date).slice(0, 7);
  const [year, month] = monthKey.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1) - 8 * 60 * 60 * 1000);
  const end = new Date(Date.UTC(year, month, 1) - 8 * 60 * 60 * 1000);
  return { monthKey, start, end };
}

function toPlan(row: PlanRow): CommercialPlan {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    audience: row.audience,
    priceCents: Number(row.price_cents),
    billingPeriodDays: row.billing_period_days,
    monthlyPoints: Number(row.monthly_points),
    isDefault: row.is_default,
  };
}

async function getDefaultPlan(client: PoolClient, role: UserRole) {
  const result = await client.query<PlanRow>(
    `SELECT *
     FROM plans
     WHERE status = 'active' AND is_default = true
       AND audience IN ('all', $1)
     ORDER BY CASE WHEN audience = $1 THEN 0 ELSE 1 END, created_at ASC
     LIMIT 1`,
    [role],
  );
  return result.rows[0] ?? null;
}

async function getPlanForUser(
  client: PoolClient,
  userId: string,
  role: UserRole,
  nowIso: string,
): Promise<PlanRow> {
  await client.query(
    `UPDATE user_plan_assignments
     SET status = 'expired'
     WHERE user_id = $1 AND status = 'active'
       AND expires_at IS NOT NULL AND expires_at <= $2`,
    [userId, nowIso],
  );
  const assigned = await client.query<PlanRow>(
    `SELECT p.*
     FROM user_plan_assignments a
     JOIN plans p ON p.id = a.plan_id
     WHERE a.user_id = $1
       AND a.status = 'active'
       AND p.status = 'active'
       AND p.audience IN ('all', $2)
     ORDER BY a.created_at DESC
     LIMIT 1`,
    [userId, role],
  );
  if (assigned.rows[0]) return assigned.rows[0];

  const fallback = await getDefaultPlan(client, role);
  if (!fallback) {
    throw new ApiError(
      "BILLING_NOT_CONFIGURED",
      "套餐与额度配置尚未完成，请联系运营人员。",
      503,
    );
  }
  return fallback;
}

async function ensureMonthlyFreeGrant(
  client: PoolClient,
  {
    userId,
    subject,
    plan,
    now,
  }: {
    userId: string;
    subject: string;
    plan: PlanRow;
    now: Date;
  },
) {
  if (plan.monthly_points <= 0) return;
  const { monthKey, end } = chinaMonthWindow(now);
  const lotKey = `free_monthly:${subject}:${monthKey}:${plan.code}`;
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO ai_credit_lots (
       user_id, subject_ref, source_type, source_ref, idempotency_key,
       points_total, points_remaining, granted_at, expires_at, status
     )
     VALUES ($1, $2, 'free_monthly', $3, $4, $5, $5, $6, $7, 'active')
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id`,
    [
      userId,
      subject,
      `${monthKey}:${plan.code}`,
      lotKey,
      plan.monthly_points,
      now.toISOString(),
      end.toISOString(),
    ],
  );
  const lot = inserted.rows[0];
  if (!lot) return;
  await client.query(
    `INSERT INTO ai_credit_transactions (
       user_id, subject_ref, lot_id, type, points_delta,
       idempotency_key, actor_type, note
     )
     VALUES ($1, $2, $3, 'grant', $4, $5, 'system', $6)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [
      userId,
      subject,
      lot.id,
      plan.monthly_points,
      `grant:${lotKey}`,
      `套餐 ${plan.name} 的 ${monthKey} 月度体验点数`,
    ],
  );
}

async function assertPlanFeature(
  client: PoolClient,
  planId: string,
  feature: AiFeature,
) {
  const result = await client.query<{ enabled: boolean }>(
    `SELECT enabled
     FROM plan_features
     WHERE plan_id = $1 AND feature_code = $2`,
    [planId, feature],
  );
  return result.rows[0]?.enabled === true;
}

async function getFeaturePrice(client: PoolClient, feature: AiFeature) {
  const result = await client.query<FeaturePriceRow>(
    `SELECT feature_code, points, version, max_output_tokens, max_estimated_cost_cny
     FROM ai_feature_prices
     WHERE feature_code = $1`,
    [feature],
  );
  return result.rows[0] ?? null;
}

async function lockBudgetBucket(
  client: PoolClient,
  scope: "global" | "user",
  ownerKey: string,
  bucketDate: string,
) {
  await client.query(
    `INSERT INTO ai_budget_buckets (scope, owner_key, bucket_date)
     VALUES ($1, $2, $3)
     ON CONFLICT (scope, owner_key, bucket_date) DO NOTHING`,
    [scope, ownerKey, bucketDate],
  );
  const result = await client.query<{
    reserved_cny: string;
    spent_cny: string;
  }>(
    `SELECT reserved_cny, spent_cny
     FROM ai_budget_buckets
     WHERE scope = $1 AND owner_key = $2 AND bucket_date = $3
     FOR UPDATE`,
    [scope, ownerKey, bucketDate],
  );
  return {
    reserved: toNumber(result.rows[0]?.reserved_cny),
    spent: toNumber(result.rows[0]?.spent_cny),
  };
}

async function addBudgetReservation(
  client: PoolClient,
  {
    userKey,
    bucketDate,
    maxCostCny,
    limits,
  }: {
    userKey: string;
    bucketDate: string;
    maxCostCny: number;
    limits: { globalCny: number; userCny: number };
  },
) {
  // 固定锁顺序：先全局、再用户，避免并发事务相互等待。
  const globalBucket = await lockBudgetBucket(client, "global", "global", bucketDate);
  if (globalBucket.spent + globalBucket.reserved + maxCostCny > limits.globalCny + 1e-9) {
    throw new ApiError(
      "AI_BUDGET_EXCEEDED",
      "今日 AI 服务预算保护已触发，请稍后再试或联系运营人员。",
      429,
      { "Retry-After": "300" },
    );
  }
  const userBucket = await lockBudgetBucket(client, "user", userKey, bucketDate);
  if (userBucket.spent + userBucket.reserved + maxCostCny > limits.userCny + 1e-9) {
    throw new ApiError(
      "AI_BUDGET_EXCEEDED",
      "今日账号的 AI 使用预算已用完，请明天再试或联系运营人员。",
      429,
      { "Retry-After": "300" },
    );
  }
  await client.query(
    `UPDATE ai_budget_buckets
     SET reserved_cny = reserved_cny + $1, updated_at = now()
     WHERE scope = 'global' AND owner_key = 'global' AND bucket_date = $2`,
    [maxCostCny, bucketDate],
  );
  await client.query(
    `UPDATE ai_budget_buckets
     SET reserved_cny = reserved_cny + $1, updated_at = now()
     WHERE scope = 'user' AND owner_key = $2 AND bucket_date = $3`,
    [maxCostCny, userKey, bucketDate],
  );
}

async function allocateCredits(
  client: PoolClient,
  {
    userId,
    subject,
    feature,
    points,
    reservationId,
    requestId,
    nowIso,
  }: {
    userId: string;
    subject: string;
    feature: AiFeature;
    points: number;
    reservationId: string;
    requestId: string;
    nowIso: string;
  },
) {
  const lots = await client.query<CreditLotRow>(
    `SELECT id, points_remaining
     FROM ai_credit_lots
     WHERE user_id = $1
       AND status = 'active'
       AND points_remaining > 0
       AND (expires_at IS NULL OR expires_at > $2)
     ORDER BY expires_at NULLS LAST, granted_at ASC, id ASC
     FOR UPDATE`,
    [userId, nowIso],
  );
  const available = lots.rows.reduce(
    (total, lot) => total + Number(lot.points_remaining),
    0,
  );
  if (available < points) {
    throw new ApiError(
      "AI_CREDIT_INSUFFICIENT",
      `AI 点数不足：本次需要 ${points} 点，当前可用 ${available} 点。请前往“套餐与额度”查看。`,
      402,
    );
  }

  let remaining = points;
  for (const lot of lots.rows) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, Number(lot.points_remaining));
    if (take <= 0) continue;
    await client.query(
      `UPDATE ai_credit_lots
       SET points_remaining = points_remaining - $1,
           status = CASE WHEN points_remaining - $1 = 0 THEN 'exhausted' ELSE status END
       WHERE id = $2`,
      [take, lot.id],
    );
    await client.query(
      `INSERT INTO ai_credit_reservation_lots (reservation_id, lot_id, points)
       VALUES ($1, $2, $3)
       ON CONFLICT (reservation_id, lot_id) DO NOTHING`,
      [reservationId, lot.id, take],
    );
    await client.query(
      `INSERT INTO ai_credit_transactions (
         user_id, subject_ref, lot_id, reservation_id, type, points_delta,
         idempotency_key, feature_code, actor_type
       )
       VALUES ($1, $2, $3, $4, 'reserve', $5, $6, $7, 'system')
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        userId,
        subject,
        lot.id,
        reservationId,
        -take,
        `reserve:${requestId}:${lot.id}`,
        feature,
      ],
    );
    remaining -= take;
  }
}

function safeIdempotencyPart(value: string) {
  return value.trim().slice(0, 160).replace(/[^A-Za-z0-9._:-]/g, "_");
}

async function recordBudgetDenial(userId: string, feature: AiFeature) {
  try {
    const recent = await query<{ id: string }>(
      `SELECT id
       FROM audit_logs
       WHERE action = 'ai.budget_denied'
         AND target_id = $1
         AND metadata->>'feature' = $2
         AND created_at > now() - interval '1 minute'
       LIMIT 1`,
      [userId, feature],
    );
    if (recent.rows[0]) return;
    await query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES (NULL, NULL, 'system', 'ai.budget_denied', 'user', $1, $2::jsonb)`,
      [
        userId,
        JSON.stringify({ feature, window: "1-minute-throttle" }),
      ],
    );
  } catch (error) {
    console.error(
      "[BUDGET_DENIAL_AUDIT_FAILED]",
      error instanceof Error ? error.name : "unknown error",
    );
  }
}

export async function beginAiCharge({
  userId,
  role,
  feature,
  idempotencyKey,
  now = new Date(),
}: {
  userId: string;
  role: UserRole;
  feature: AiFeature;
  idempotencyKey?: string | null;
  now?: Date;
}): Promise<StartedAiCharge> {
  const mode = getBillingMode();
  const nowIso = now.toISOString();
  const bucketDate = chinaDateKey(now);
  const subject = subjectRef(userId);
  const limits = getDailyBudgetLimits();

  try {
    return await withTransaction(async (client) => {
      let plan: PlanRow | null = null;
      let price: FeaturePriceRow | null = null;
      let points = 0;

      if (mode !== "off") {
        plan = await getPlanForUser(client, userId, role, nowIso);
        await ensureMonthlyFreeGrant(client, {
          userId,
          subject,
          plan,
          now,
        });
        price = await getFeaturePrice(client, feature);
        if (!price) {
          throw new ApiError(
            "BILLING_NOT_CONFIGURED",
            "该 AI 功能的点数配置尚未完成，请联系运营人员。",
            503,
          );
        }
        points = Number(price.points);
        if (mode === "enforce") {
          const enabled = await assertPlanFeature(client, plan.id, feature);
          if (!enabled) {
            throw new ApiError(
              "PLAN_FEATURE_UNAVAILABLE",
              "当前套餐不包含这项 AI 功能，请升级套餐或联系运营人员。",
              403,
            );
          }
        }
      }

      const maxCostCny =
        price !== null ? toNumber(price.max_estimated_cost_cny) : 1;
      await addBudgetReservation(client, {
        userKey: subject,
        bucketDate,
        maxCostCny,
        limits,
      });

      let reservationKey = `ai:${feature}:${safeIdempotencyPart(
        idempotencyKey?.trim() || randomUUID(),
      )}`;
      const existing = await client.query<{ status: string }>(
        `SELECT status FROM ai_quota_reservations WHERE idempotency_key = $1`,
        [reservationKey],
      );
      if (existing.rows[0]) {
        if (
          existing.rows[0].status === "reserved" ||
          existing.rows[0].status === "settled"
        ) {
          throw new ApiError(
            existing.rows[0].status === "reserved"
              ? "AI_REQUEST_IN_PROGRESS"
              : "AI_REQUEST_ALREADY_PROCESSED",
            existing.rows[0].status === "reserved"
              ? "该 AI 请求正在处理中，请勿重复提交。"
              : "该 AI 请求已经处理过，请刷新页面查看结果，避免重复扣费。",
            409,
          );
        }
        // 上一次请求失败并释放额度后，允许用户用同一个幂等键发起一次新的尝试。
        reservationKey = `${reservationKey}:${randomUUID()}`;
      }

      const reservationId = randomUUID();
      const requestId = randomUUID();
      await client.query(
        `INSERT INTO ai_quota_reservations (
           id, request_id, idempotency_key, user_id, subject_ref,
           billing_mode, feature_code, plan_code, price_version, points,
           reserved_cost_cny, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'reserved')`,
        [
          reservationId,
          requestId,
          reservationKey,
          userId,
          subject,
          mode,
          feature,
          plan?.code ?? null,
          price?.version ?? null,
          mode === "off" ? 1 : points,
          maxCostCny,
        ],
      );

      if (mode === "enforce") {
        await allocateCredits(client, {
          userId,
          subject,
          feature,
          points,
          reservationId,
          requestId,
          nowIso,
        });
      } else if (mode === "shadow") {
        // Shadow 模式只计算本应发生的判断，绝不扣真实点数、不阻断业务，
        // 也不写任何预占分配流水。
        if (plan && !(await assertPlanFeature(client, plan.id, feature))) {
          console.warn(
            `[BILLING_SHADOW] would-block feature=${feature} code=PLAN_FEATURE_UNAVAILABLE`,
          );
        }
        const availableResult = await client.query<{
          available: string | number | null;
        }>(
          `SELECT COALESCE(sum(points_remaining), 0)::bigint AS available
           FROM ai_credit_lots
           WHERE user_id = $1
             AND status = 'active'
             AND points_remaining > 0
             AND (expires_at IS NULL OR expires_at > $2)`,
          [userId, nowIso],
        );
        if (toNumber(availableResult.rows[0]?.available) < points) {
          console.warn(
            `[BILLING_SHADOW] would-block feature=${feature} code=AI_CREDIT_INSUFFICIENT`,
          );
        }
      }

      return {
        reservationId,
        requestId,
        feature,
        mode,
        points: mode === "off" ? 0 : points,
        subjectRef: subject,
        bucketDate,
        maxOutputTokens:
          mode === "enforce" && price ? Number(price.max_output_tokens) : null,
      };
    });
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.code === "AI_BUDGET_EXCEEDED" ||
        error.code === "BILLING_NOT_CONFIGURED")
    ) {
      await recordBudgetDenial(userId, feature);
    }
    if (
      isPgError(error, "23505") &&
      String(error.constraint ?? "").includes("idempotency")
    ) {
      throw new ApiError(
        "AI_REQUEST_IN_PROGRESS",
        "该 AI 请求正在处理中，请勿重复提交。",
        409,
      );
    }
    throw error;
  }
}

async function actualCostForRequest(requestId: string, client: PoolClient) {
  const result = await client.query<{ cost: string | number | null }>(
    `SELECT COALESCE(sum(estimated_cost_cny), 0)::numeric AS cost
     FROM ai_usage_events
     WHERE request_id = $1`,
    [requestId],
  );
  return toNumber(result.rows[0]?.cost);
}

async function finalizeBudget(
  client: PoolClient,
  reservation: ReservationRow,
  subject: string,
  bucketDate: string,
  actualCost: number,
) {
  const reservedCost = toNumber(reservation.reserved_cost_cny);
  await client.query(
    `UPDATE ai_budget_buckets
     SET reserved_cny = GREATEST(0, reserved_cny - $1),
         spent_cny = spent_cny + $2,
         updated_at = now()
     WHERE scope = 'global' AND owner_key = 'global' AND bucket_date = $3`,
    [reservedCost, actualCost, bucketDate],
  );
  await client.query(
    `UPDATE ai_budget_buckets
     SET reserved_cny = GREATEST(0, reserved_cny - $1),
         spent_cny = spent_cny + $2,
         updated_at = now()
     WHERE scope = 'user' AND owner_key = $3 AND bucket_date = $4`,
    [reservedCost, actualCost, subject, bucketDate],
  );
}

function reservationBucketDate(reservation: ReservationRow, charge?: StartedAiCharge) {
  if (charge?.bucketDate) return charge.bucketDate;
  return chinaDateKey(new Date(reservation.created_at));
}

async function settleOrRelease(
  reservationId: string,
  outcome: "settled" | "released" | "expired",
  reason: string | null,
  charge?: StartedAiCharge,
) {
  await withTransaction(async (client) => {
    const found = await client.query<ReservationRow>(
      `SELECT id, request_id, user_id, subject_ref, billing_mode, feature_code,
              points, reserved_cost_cny, status, created_at, expires_at
       FROM ai_quota_reservations
       WHERE id = $1
       FOR UPDATE`,
      [reservationId],
    );
    const reservation = found.rows[0];
    if (!reservation || reservation.status !== "reserved") return;

    const actualCost = await actualCostForRequest(reservation.request_id, client);
    await finalizeBudget(
      client,
      reservation,
      reservation.subject_ref,
      reservationBucketDate(reservation, charge),
      actualCost,
    );

    if (reservation.billing_mode === "enforce" && outcome !== "settled") {
      const allocations = await client.query<{
        lot_id: string;
        points: number;
      }>(
        `SELECT lot_id, points
         FROM ai_credit_reservation_lots
         WHERE reservation_id = $1
         ORDER BY lot_id`,
        [reservationId],
      );
      for (const allocation of allocations.rows) {
        const updated = await client.query<{ points_remaining: number }>(
          `UPDATE ai_credit_lots
           SET points_remaining = points_remaining + $1,
               status = CASE WHEN status = 'exhausted' THEN 'active' ELSE status END
           WHERE id = $2
           RETURNING points_remaining`,
          [allocation.points, allocation.lot_id],
        );
        await client.query(
          `INSERT INTO ai_credit_transactions (
             user_id, subject_ref, lot_id, reservation_id, type, points_delta,
             idempotency_key, feature_code, actor_type, note
           )
           VALUES ($1, $2, $3, $4, 'release', $5, $6, $7, 'system', $8)
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [
            reservation.user_id,
            reservation.subject_ref,
            allocation.lot_id,
            reservationId,
            allocation.points,
            `release:${reservationId}:${allocation.lot_id}`,
            reservation.feature_code,
            outcome === "expired" ? "预占过期自动释放" : "AI 调用未成功，返还点数",
          ],
        );
        void updated;
      }
    } else if (reservation.billing_mode === "enforce") {
      await client.query(
        `INSERT INTO ai_credit_transactions (
           user_id, subject_ref, reservation_id, type, points_delta,
           idempotency_key, feature_code, actor_type
         )
         VALUES ($1, $2, $3, 'settle', 0, $4, $5, 'system')
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          reservation.user_id,
          reservation.subject_ref,
          reservationId,
          `settle:${reservationId}`,
          reservation.feature_code,
        ],
      );
    }

    await client.query(
      `UPDATE ai_quota_reservations
       SET status = $1, actual_cost_cny = $2, reason = $3, resolved_at = now()
       WHERE id = $4 AND status = 'reserved'`,
      [outcome, actualCost, reason, reservationId],
    );
  });
}

export async function settleAiCharge(charge: StartedAiCharge) {
  await settleOrRelease(charge.reservationId, "settled", null, charge);
}

export async function releaseAiCharge(
  charge: StartedAiCharge,
  reason: string | null,
) {
  await settleOrRelease(charge.reservationId, "released", reason, charge);
}

export async function withAiCharge<T>(
  options: {
    userId: string;
    role: UserRole;
    feature: AiFeature;
    request?: Request;
    idempotencyKey?: string | null;
  },
  operation: (requestId: string) => Promise<T>,
): Promise<T> {
  const charge = await beginAiCharge({
    userId: options.userId,
    role: options.role,
    feature: options.feature,
    idempotencyKey:
      options.idempotencyKey ?? options.request?.headers.get("idempotency-key"),
  });
  await recordProductEvent("ai_requested", {
    userId: options.userId,
    role: options.role,
    properties: {
      feature: charge.feature,
      mode: charge.mode,
      points: charge.points,
    },
  });

  let result: T;
  try {
    result = await runWithAiOutputLimit(charge.maxOutputTokens, () =>
      operation(charge.requestId),
    );
  } catch (error) {
    await recordProductEvent("ai_failed", {
      userId: options.userId,
      role: options.role,
      properties: {
        feature: charge.feature,
        errorCode:
          error instanceof ApiError ? error.code : "AI_OPERATION_FAILED",
      },
    });
    try {
      await releaseAiCharge(
        charge,
        error instanceof ApiError ? error.code : "AI_OPERATION_FAILED",
      );
    } catch (releaseError) {
      console.error(
        "[BILLING_RELEASE_FAILED]",
        charge.feature,
        charge.requestId,
        releaseError instanceof Error ? releaseError.name : "unknown error",
      );
    }
    throw error;
  }

  try {
    await settleAiCharge(charge);
  } catch (settleError) {
    // 结果已经保存时，不把已成功的结果伪装成失败；保留预占并记录告警，等待人工对账或过期任务处理。
    console.error(
      "[BILLING_SETTLE_FAILED]",
      charge.feature,
      charge.requestId,
      settleError instanceof Error ? settleError.name : "unknown error",
    );
  }
  await recordProductEvent("ai_completed", {
    userId: options.userId,
    role: options.role,
    properties: { feature: charge.feature, points: charge.points },
  });
  return result;
}

export async function getCommercialAccount(
  userId: string,
  role: UserRole,
): Promise<CommercialAccount> {
  const subject = subjectRef(userId);
  const now = new Date();
  const mode = getBillingMode();
  const plan = await withTransaction(async (client) => {
    const found = await getPlanForUser(client, userId, role, now.toISOString());
    await ensureMonthlyFreeGrant(client, { userId, subject, plan: found, now });
    return found;
  });

  const [balanceResult, lotsResult, transactionsResult, pricesResult] =
    await Promise.all([
      query<{ balance: string | number | null }>(
        `SELECT COALESCE(sum(points_remaining), 0)::bigint AS balance
         FROM ai_credit_lots
         WHERE user_id = $1
           AND status = 'active'
           AND points_remaining > 0
           AND (expires_at IS NULL OR expires_at > now())`,
        [userId],
      ),
      query<{ active_lots: number; expiring_soon: string | number | null }>(
        `SELECT
           count(*)::int AS active_lots,
           COALESCE(sum(points_remaining) FILTER (
             WHERE expires_at IS NOT NULL AND expires_at <= now() + interval '7 days'
           ), 0)::bigint AS expiring_soon
         FROM ai_credit_lots
         WHERE user_id = $1
           AND status = 'active'
           AND points_remaining > 0
           AND (expires_at IS NULL OR expires_at > now())`,
        [userId],
      ),
      query<{
        id: string;
        type: string;
        points_delta: number;
        feature_code: string | null;
        note: string | null;
        created_at: Date;
      }>(
        `SELECT id, type, points_delta, feature_code, note, created_at
         FROM ai_credit_transactions
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 30`,
        [userId],
      ),
      query<{
        feature_code: AiFeature;
        points: number;
        version: string;
      }>(
        `SELECT feature_code, points, version
         FROM ai_feature_prices
         ORDER BY feature_code ASC`,
      ),
    ]);

  const lots = lotsResult.rows[0];
  return {
    billingMode: mode,
    plan: toPlan(plan),
    balance: toNumber(balanceResult.rows[0]?.balance),
    activeLots: lots?.active_lots ?? 0,
    expiringSoonPoints: toNumber(lots?.expiring_soon),
    recentTransactions: transactionsResult.rows.map((row) => ({
      id: row.id,
      type: row.type,
      pointsDelta: Number(row.points_delta),
      featureCode: row.feature_code,
      note: row.note,
      createdAt: toIso(row.created_at),
    })),
    featurePrices: pricesResult.rows.map((row) => ({
      featureCode: row.feature_code,
      points: Number(row.points),
      version: row.version,
    })),
  };
}

export async function listActivePlans() {
  const result = await query<PlanRow>(
    `SELECT * FROM plans WHERE status = 'active' ORDER BY price_cents ASC, created_at ASC`,
  );
  return result.rows.map(toPlan);
}

export async function adminAdjustCredits({
  userId,
  points,
  reason,
  actorId,
  actorRole = "admin",
}: {
  userId: string;
  points: number;
  reason: string;
  actorId: string;
  actorRole?: string;
}) {
  if (!Number.isInteger(points) || points === 0) {
    throw new ApiError("INVALID_REQUEST", "调整点数必须是非零整数。", 400);
  }
  if (Math.abs(points) > 100000) {
    throw new ApiError("INVALID_REQUEST", "单次调整点数不能超过 100000。", 400);
  }
  if (reason.trim().length < 2) {
    throw new ApiError("INVALID_REQUEST", "请填写至少 2 个字符的调整原因。", 400);
  }
  const subject = subjectRef(userId);
  const requestedAt = new Date().toISOString();
  const adjustmentId = randomUUID();
  await withTransaction(async (client) => {
    const user = await client.query<{ id: string }>(
      "SELECT id FROM users WHERE id = $1",
      [userId],
    );
    if (!user.rows[0]) {
      throw new ApiError("USER_NOT_FOUND", "用户不存在。", 404);
    }
    if (points > 0) {
      const lotId = randomUUID();
      const lotKey = `admin_grant:${adjustmentId}`;
      await client.query(
        `INSERT INTO ai_credit_lots (
           id, user_id, subject_ref, source_type, source_ref, idempotency_key,
           points_total, points_remaining, status, note, created_by
         )
         VALUES ($1, $2, $3, 'admin_adjust', $4, $5, $6, $6, 'active', $7, $8)`,
        [
          lotId,
          userId,
          subject,
          adjustmentId,
          lotKey,
          points,
          reason.trim(),
          actorId,
        ],
      );
      await client.query(
        `INSERT INTO ai_credit_transactions (
           user_id, subject_ref, lot_id, type, points_delta,
           idempotency_key, actor_type, actor_id, note
         )
         VALUES ($1, $2, $3, 'adjust', $4, $5, 'admin', $6, $7)`,
        [
          userId,
          subject,
          lotId,
          points,
          `adjust:${adjustmentId}`,
          actorId,
          reason.trim(),
        ],
      );
      await client.query(
        `INSERT INTO audit_logs (
           actor_user_id, actor_ref, actor_role, action, target_type,
           target_id, metadata
         )
         VALUES ($1, $2, $3, 'credits.adjust', 'user', $4, $5::jsonb)`,
        [
          actorId,
          subjectRef(actorId),
          actorRole,
          userId,
          JSON.stringify({ points, reason: reason.trim(), direction: "grant" }),
        ],
      );
      return;
    }

    const lots = await client.query<CreditLotRow>(
      `SELECT id, points_remaining
       FROM ai_credit_lots
       WHERE user_id = $1
         AND status = 'active'
         AND points_remaining > 0
         AND (expires_at IS NULL OR expires_at > $2)
       ORDER BY expires_at NULLS LAST, granted_at ASC, id ASC
       FOR UPDATE`,
      [userId, requestedAt],
    );
    const amount = Math.abs(points);
    const available = lots.rows.reduce(
      (sum, lot) => sum + Number(lot.points_remaining),
      0,
    );
    if (available < amount) {
      throw new ApiError(
        "AI_CREDIT_INSUFFICIENT",
        `该用户当前可用 ${available} 点，不足以扣减 ${amount} 点。`,
        409,
      );
    }
    let remaining = amount;
    for (const lot of lots.rows) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, Number(lot.points_remaining));
      if (take <= 0) continue;
      await client.query(
        `UPDATE ai_credit_lots
         SET points_remaining = points_remaining - $1,
             status = CASE WHEN points_remaining - $1 = 0 THEN 'exhausted' ELSE status END
         WHERE id = $2`,
        [take, lot.id],
      );
      await client.query(
        `INSERT INTO ai_credit_transactions (
           user_id, subject_ref, lot_id, type, points_delta,
           idempotency_key, actor_type, actor_id, note
         )
         VALUES ($1, $2, $3, 'adjust', $4, $5, 'admin', $6, $7)`,
        [
          userId,
          subject,
          lot.id,
          -take,
          `adjust:${adjustmentId}:${lot.id}`,
          actorId,
          reason.trim(),
        ],
      );
      remaining -= take;
    }
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata
       )
       VALUES ($1, $2, $3, 'credits.adjust', 'user', $4, $5::jsonb)`,
      [
        actorId,
        subjectRef(actorId),
        actorRole,
        userId,
        JSON.stringify({
          points,
          reason: reason.trim(),
          direction: "deduct",
        }),
      ],
    );
  });
}

export async function releaseExpiredReservations(limit = 50) {
  const expired = await query<{ id: string }>(
    `SELECT id
     FROM ai_quota_reservations
     WHERE status = 'reserved' AND expires_at <= now()
     ORDER BY expires_at ASC
     LIMIT $1`,
    [Math.min(200, Math.max(1, limit))],
  );
  let released = 0;
  for (const row of expired.rows) {
    await settleOrRelease(row.id, "expired", "预占过期自动释放");
    released += 1;
  }
  return { released };
}

export async function getMonthlyGrantPreview() {
  const result = await query<{ code: string; monthly_points: number }>(
    `SELECT code, monthly_points FROM plans WHERE status = 'active' AND is_default = true LIMIT 1`,
  );
  return result.rows[0] ?? { code: FREE_TRIAL_PLAN_CODE, monthly_points: 0 };
}
