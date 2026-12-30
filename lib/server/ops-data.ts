if (typeof window !== "undefined") {
  throw new Error("运营数据模块不能在浏览器中运行。");
}

import { query } from "./db";

function n(value: string | number | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export type OpsOverview = {
  users: {
    total: number;
    seekers: number;
    recruiters: number;
    verified: number;
    newLast7Days: number;
  };
  ai: {
    calls30d: number;
    attempts30d: number;
    successfulCalls30d: number;
    failedAttempts30d: number;
    estimatedCostCny30d: number;
    settledPoints30d: number;
  };
  credits: {
    outstandingPoints: number;
    grantedPoints30d: number;
    activeLots: number;
  };
  orders: {
    paidCount: number;
    paidRevenueCny: number;
    refundedCny: number;
    paidRevenue30dCny: number;
    refunded30dCny: number;
    pendingCount: number;
  };
  feedback: {
    total: number;
    newCount: number;
    averageRating: number | null;
  };
};

export type OpsUserRow = {
  id: string;
  email: string;
  name: string;
  role: "seeker" | "recruiter";
  emailVerifiedAt: string | null;
  planName: string | null;
  balance: number;
  createdAt: string;
};

export type OpsFeedbackRow = {
  id: string;
  userEmail: string | null;
  role: string;
  category: string;
  rating: number | null;
  message: string;
  pagePath: string | null;
  contactEmail: string | null;
  contactConsent: boolean;
  status: string;
  adminNote: string | null;
  createdAt: string;
};

export type OpsAuditRow = {
  id: string;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: unknown;
  createdAt: string;
};

export async function getOpsOverview(): Promise<OpsOverview> {
  const [users, ai, credits, orders, feedback] = await Promise.all([
    query<{
      total: number;
      seekers: number;
      recruiters: number;
      verified: number;
      new_last_7_days: number;
    }>(
      `SELECT
         count(*)::int AS total,
         count(*) FILTER (WHERE role = 'seeker')::int AS seekers,
         count(*) FILTER (WHERE role = 'recruiter')::int AS recruiters,
         count(*) FILTER (WHERE email_verified_at IS NOT NULL)::int AS verified,
         count(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS new_last_7_days
       FROM users`,
    ),
    query<{
      calls: number;
      attempts: number;
      successful_calls: number;
      failed_attempts: number;
      cost: string | number | null;
      settled_points: string | number | null;
    }>(
      `WITH recent AS (
         SELECT * FROM ai_usage_events
         WHERE created_at >= now() - interval '30 days'
       )
       SELECT
         count(DISTINCT request_id)::int AS calls,
         count(*)::int AS attempts,
         count(DISTINCT request_id) FILTER (WHERE status = 'success')::int AS successful_calls,
         count(*) FILTER (WHERE status <> 'success')::int AS failed_attempts,
         COALESCE(sum(estimated_cost_cny), 0)::numeric AS cost,
         (SELECT COALESCE(sum(points), 0)::bigint
          FROM ai_quota_reservations
          WHERE status = 'settled'
            AND billing_mode = 'enforce'
            AND created_at >= now() - interval '30 days') AS settled_points
       FROM recent`,
    ),
    query<{
      outstanding: string | number | null;
      granted_30d: string | number | null;
      active_lots: number;
    }>(
      `SELECT
         COALESCE(sum(points_remaining) FILTER (
           WHERE status = 'active'
             AND points_remaining > 0
             AND (expires_at IS NULL OR expires_at > now())
         ), 0)::bigint AS outstanding,
         COALESCE(sum(points_total) FILTER (
           WHERE created_at >= now() - interval '30 days'
         ), 0)::bigint AS granted_30d,
         count(*) FILTER (
           WHERE status = 'active'
             AND points_remaining > 0
             AND (expires_at IS NULL OR expires_at > now())
         )::int AS active_lots
       FROM ai_credit_lots`,
    ),
    query<{
      paid_count: number;
      paid_csv: string | number | null;
      refunded_cny: string | number | null;
      paid_30d_cents: string | number | null;
      refunded_30d_cents: string | number | null;
      pending_count: number;
    }>(
      `SELECT
         count(*) FILTER (WHERE status = 'paid')::int AS paid_count,
         COALESCE(sum(amount_cents) FILTER (WHERE status = 'paid'), 0)::bigint AS paid_csv,
         COALESCE(sum(amount_cents) FILTER (WHERE status = 'refunded'), 0)::bigint AS refunded_cny,
         COALESCE(sum(amount_cents) FILTER (
           WHERE status IN ('paid', 'refunded')
             AND COALESCE(paid_at, created_at) >= now() - interval '30 days'
         ), 0)::bigint AS paid_30d_cents,
         COALESCE(sum(amount_cents) FILTER (
           WHERE status = 'refunded'
             AND updated_at >= now() - interval '30 days'
         ), 0)::bigint AS refunded_30d_cents,
         count(*) FILTER (WHERE status = 'pending_payment')::int AS pending_count
       FROM billing_orders`,
    ),
    query<{
      total: number;
      new_count: number;
      average_rating: string | number | null;
    }>(
      `SELECT
         count(*)::int AS total,
         count(*) FILTER (WHERE status = 'new')::int AS new_count,
         avg(rating)::float8 AS average_rating
       FROM feedback_submissions`,
    ),
  ]);

  const userRow = users.rows[0];
  const aiRow = ai.rows[0];
  const creditRow = credits.rows[0];
  const orderRow = orders.rows[0];
  const feedbackRow = feedback.rows[0];

  return {
    users: {
      total: userRow?.total ?? 0,
      seekers: userRow?.seekers ?? 0,
      recruiters: userRow?.recruiters ?? 0,
      verified: userRow?.verified ?? 0,
      newLast7Days: userRow?.new_last_7_days ?? 0,
    },
    ai: {
      calls30d: aiRow?.calls ?? 0,
      attempts30d: aiRow?.attempts ?? 0,
      successfulCalls30d: aiRow?.successful_calls ?? 0,
      failedAttempts30d: aiRow?.failed_attempts ?? 0,
      estimatedCostCny30d: n(aiRow?.cost),
      settledPoints30d: n(aiRow?.settled_points),
    },
    credits: {
      outstandingPoints: n(creditRow?.outstanding),
      grantedPoints30d: n(creditRow?.granted_30d),
      activeLots: creditRow?.active_lots ?? 0,
    },
    orders: {
      paidCount: orderRow?.paid_count ?? 0,
      paidRevenueCny: n(orderRow?.paid_csv) / 100,
      refundedCny: n(orderRow?.refunded_cny) / 100,
      paidRevenue30dCny: n(orderRow?.paid_30d_cents) / 100,
      refunded30dCny: n(orderRow?.refunded_30d_cents) / 100,
      pendingCount: orderRow?.pending_count ?? 0,
    },
    feedback: {
      total: feedbackRow?.total ?? 0,
      newCount: feedbackRow?.new_count ?? 0,
      averageRating:
        feedbackRow?.average_rating === null ||
        feedbackRow?.average_rating === undefined
          ? null
          : n(feedbackRow.average_rating),
    },
  };
}

export async function listOpsUsers(search = ""): Promise<OpsUserRow[]> {
  const keyword = search.trim().slice(0, 80);
  const result = await query<{
    id: string;
    email: string;
    name: string;
    role: "seeker" | "recruiter";
    email_verified_at: Date | null;
    plan_name: string | null;
    balance: string | number | null;
    created_at: Date;
  }>(
    `SELECT
       u.id, u.email, u.name, u.role, u.email_verified_at, u.created_at,
       (
         SELECT p.name
         FROM user_plan_assignments a
         JOIN plans p ON p.id = a.plan_id
         WHERE a.user_id = u.id AND a.status = 'active'
           AND (a.expires_at IS NULL OR a.expires_at > now())
         ORDER BY a.created_at DESC LIMIT 1
       ) AS plan_name,
       COALESCE((
         SELECT sum(l.points_remaining)
         FROM ai_credit_lots l
         WHERE l.user_id = u.id
           AND l.status = 'active'
           AND l.points_remaining > 0
           AND (l.expires_at IS NULL OR l.expires_at > now())
       ), 0)::bigint AS balance
     FROM users u
     WHERE ($1 = '' OR u.email ILIKE '%' || $1 || '%' OR u.name ILIKE '%' || $1 || '%')
     ORDER BY u.created_at DESC
     LIMIT 50`,
    [keyword],
  );
  return result.rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    emailVerifiedAt: row.email_verified_at
      ? row.email_verified_at.toISOString()
      : null,
    planName: row.plan_name,
    balance: n(row.balance),
    createdAt: row.created_at.toISOString(),
  }));
}

export async function listOpsFeedback(limit = 50): Promise<OpsFeedbackRow[]> {
  const result = await query<{
    id: string;
    user_email: string | null;
    role: string;
    category: string;
    rating: number | null;
    message: string;
    page_path: string | null;
    contact_email: string | null;
    contact_consent: boolean;
    status: string;
    admin_note: string | null;
    created_at: Date;
  }>(
    `SELECT f.id, u.email AS user_email, f.role, f.category, f.rating,
            f.message, f.page_path, f.contact_email, f.contact_consent,
            f.status, f.admin_note, f.created_at
     FROM feedback_submissions f
     LEFT JOIN users u ON u.id = f.user_id
     ORDER BY f.created_at DESC
     LIMIT $1`,
    [Math.min(100, Math.max(1, limit))],
  );
  return result.rows.map((row) => ({
    id: row.id,
    userEmail: row.user_email,
    role: row.role,
    category: row.category,
    rating: row.rating,
    message: row.message,
    pagePath: row.page_path,
    contactEmail: row.contact_email,
    contactConsent: row.contact_consent,
    status: row.status,
    adminNote: row.admin_note,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function listOpsAudit(limit = 50): Promise<OpsAuditRow[]> {
  const result = await query<{
    id: string;
    actor_role: string | null;
    action: string;
    target_type: string | null;
    target_id: string | null;
    metadata: unknown;
    created_at: Date;
  }>(
    `SELECT id, actor_role, action, target_type, target_id, metadata, created_at
     FROM audit_logs
     ORDER BY created_at DESC
     LIMIT $1`,
    [Math.min(100, Math.max(1, limit))],
  );
  return result.rows.map((row) => ({
    id: row.id,
    actorRole: row.actor_role,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function searchOpsUsers(search: string) {
  return listOpsUsers(search);
}
