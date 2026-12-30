-- 第五阶段：套餐目录、AI 功能价格、额度批次、不可变流水与预占
-- 仅新增表和配置，不修改 001-003 的业务数据与评分相关表。

CREATE TABLE IF NOT EXISTS plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (char_length(code) BETWEEN 1 AND 64),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description TEXT,
  audience TEXT NOT NULL DEFAULT 'all'
    CHECK (audience IN ('all', 'seeker', 'recruiter')),
  price_cents INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  billing_period_days INTEGER CHECK (
    billing_period_days IS NULL OR billing_period_days > 0
  ),
  monthly_points INTEGER NOT NULL DEFAULT 0 CHECK (monthly_points >= 0),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS plans_single_active_default_idx
  ON plans ((status))
  WHERE is_default = true AND status = 'active';

CREATE TABLE IF NOT EXISTS plan_features (
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  feature_code TEXT NOT NULL CHECK (char_length(feature_code) BETWEEN 1 AND 80),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, feature_code)
);

CREATE TABLE IF NOT EXISTS ai_feature_prices (
  feature_code TEXT PRIMARY KEY CHECK (char_length(feature_code) BETWEEN 1 AND 80),
  points INTEGER NOT NULL CHECK (points > 0),
  version TEXT NOT NULL DEFAULT '2026-12-29-v1',
  max_output_tokens INTEGER NOT NULL CHECK (max_output_tokens BETWEEN 1 AND 32768),
  max_estimated_cost_cny NUMERIC(16, 8) NOT NULL
    CHECK (max_estimated_cost_cny > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_plan_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'expired', 'cancelled')),
  source TEXT NOT NULL DEFAULT 'admin'
    CHECK (source IN ('default', 'trial', 'admin', 'subscription')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  created_by UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS user_plan_assignments_one_active_idx
  ON user_plan_assignments (user_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS user_plan_assignments_user_created_idx
  ON user_plan_assignments (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_credit_lots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  subject_ref TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (
    source_type IN (
      'free_monthly', 'trial', 'paid_pack', 'subscription',
      'admin_adjust', 'refund'
    )
  ),
  source_ref TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  points_total INTEGER NOT NULL CHECK (points_total > 0),
  points_remaining INTEGER NOT NULL
    CHECK (points_remaining >= 0 AND points_remaining <= points_total),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'expired', 'exhausted', 'reversed')),
  note TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_credit_lots_user_expiry_idx
  ON ai_credit_lots (user_id, expires_at NULLS LAST, granted_at);

CREATE TABLE IF NOT EXISTS ai_quota_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  subject_ref TEXT NOT NULL,
  billing_mode TEXT NOT NULL DEFAULT 'enforce'
    CHECK (billing_mode IN ('off', 'shadow', 'enforce')),
  feature_code TEXT NOT NULL,
  plan_code TEXT,
  price_version TEXT,
  points INTEGER NOT NULL CHECK (points > 0),
  reserved_cost_cny NUMERIC(16, 8) NOT NULL DEFAULT 0
    CHECK (reserved_cost_cny >= 0),
  actual_cost_cny NUMERIC(16, 8) CHECK (
    actual_cost_cny IS NULL OR actual_cost_cny >= 0
  ),
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'settled', 'released', 'expired')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '10 minutes'),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS ai_quota_reservations_user_created_idx
  ON ai_quota_reservations (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_quota_reservations_open_idx
  ON ai_quota_reservations (expires_at)
  WHERE status = 'reserved';

CREATE TABLE IF NOT EXISTS ai_credit_reservation_lots (
  reservation_id UUID NOT NULL
    REFERENCES ai_quota_reservations(id) ON DELETE CASCADE,
  lot_id UUID NOT NULL REFERENCES ai_credit_lots(id) ON DELETE RESTRICT,
  points INTEGER NOT NULL CHECK (points > 0),
  PRIMARY KEY (reservation_id, lot_id)
);

CREATE TABLE IF NOT EXISTS ai_credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  subject_ref TEXT NOT NULL,
  lot_id UUID REFERENCES ai_credit_lots(id) ON DELETE SET NULL,
  reservation_id UUID REFERENCES ai_quota_reservations(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (
    type IN ('grant', 'reserve', 'settle', 'release', 'expire', 'refund', 'adjust')
  ),
  points_delta INTEGER NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  feature_code TEXT,
  actor_type TEXT NOT NULL DEFAULT 'system'
    CHECK (actor_type IN ('system', 'user', 'admin')),
  actor_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_credit_transactions_user_created_idx
  ON ai_credit_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_credit_transactions_reservation_idx
  ON ai_credit_transactions (reservation_id);

CREATE TABLE IF NOT EXISTS ai_budget_buckets (
  scope TEXT NOT NULL CHECK (scope IN ('global', 'user')),
  owner_key TEXT NOT NULL,
  bucket_date DATE NOT NULL,
  reserved_cny NUMERIC(16, 8) NOT NULL DEFAULT 0 CHECK (reserved_cny >= 0),
  spent_cny NUMERIC(16, 8) NOT NULL DEFAULT 0 CHECK (spent_cny >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, owner_key, bucket_date)
);

CREATE OR REPLACE FUNCTION ai_recruit_prevent_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_setting('app.allow_financial_delete', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'append-only table: % cannot be updated or deleted', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS ai_credit_transactions_immutable ON ai_credit_transactions;
CREATE TRIGGER ai_credit_transactions_immutable
  BEFORE UPDATE OR DELETE ON ai_credit_transactions
  FOR EACH ROW EXECUTE FUNCTION ai_recruit_prevent_mutation();

-- 默认内测体验套餐：只作为可配置默认值，不代表正式售价。
INSERT INTO plans (
  code, name, description, audience, price_cents, billing_period_days,
  monthly_points, status, is_default
)
VALUES (
  'beta_trial',
  '内测体验版',
  '内测阶段默认体验套餐，每月赠送体验 AI 点数；正式价格与权益以运营发布为准。',
  'all',
  0,
  30,
  40,
  'active',
  true
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO plan_features (plan_id, feature_code, enabled)
SELECT p.id, feature_code, true
FROM plans p
CROSS JOIN (
  VALUES
    ('recruiter_resume_analysis'),
    ('seeker_resume_diagnosis'),
    ('jd_analysis'),
    ('jd_reanalysis'),
    ('recruiter_match'),
    ('resume_optimization'),
    ('seeker_match'),
    ('interview_questions'),
    ('interview_answer'),
    ('interview_summary')
) AS features(feature_code)
WHERE p.code = 'beta_trial'
ON CONFLICT (plan_id, feature_code) DO NOTHING;

INSERT INTO ai_feature_prices (
  feature_code, points, version, max_output_tokens, max_estimated_cost_cny
)
VALUES
  ('recruiter_resume_analysis', 4, '2026-12-29-v1', 5000, 1.00000000),
  ('seeker_resume_diagnosis', 4, '2026-12-29-v1', 5000, 1.00000000),
  ('jd_analysis', 2, '2026-12-29-v1', 4000, 0.80000000),
  ('jd_reanalysis', 2, '2026-12-29-v1', 4000, 0.80000000),
  ('recruiter_match', 3, '2026-12-29-v1', 4500, 1.00000000),
  ('resume_optimization', 3, '2026-12-29-v1', 5000, 1.00000000),
  ('seeker_match', 4, '2026-12-29-v1', 4500, 1.00000000),
  ('interview_questions', 2, '2026-12-29-v1', 2500, 0.60000000),
  ('interview_answer', 1, '2026-12-29-v1', 1500, 0.50000000),
  ('interview_summary', 2, '2026-12-29-v1', 3000, 0.80000000)
ON CONFLICT (feature_code) DO NOTHING;
