-- 第六阶段：分布式限流、管理员 MFA、订单退款冲正、账户删除留存、
-- 第一方漏斗事件与 AI 价格版本。仅新增表/列/约束，不删除既有业务数据。

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  hits INTEGER NOT NULL CHECK (hits > 0),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (bucket_key, window_start)
);

CREATE INDEX IF NOT EXISTS rate_limit_buckets_expires_idx
  ON rate_limit_buckets (expires_at);

CREATE TABLE IF NOT EXISTS admin_mfa_credentials (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret_ciphertext TEXT NOT NULL,
  enabled_at TIMESTAMPTZ,
  recovery_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_used_step BIGINT,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE billing_orders
  DROP CONSTRAINT IF EXISTS billing_orders_status_check;
ALTER TABLE billing_orders
  ADD CONSTRAINT billing_orders_status_check
  CHECK (status IN (
    'pending_payment', 'paid', 'partially_refunded', 'refunded',
    'cancelled', 'failed'
  ));

ALTER TABLE billing_orders
  ADD COLUMN IF NOT EXISTS refunded_points INTEGER NOT NULL DEFAULT 0
    CHECK (refunded_points >= 0);
ALTER TABLE billing_orders
  ADD COLUMN IF NOT EXISTS refunded_amount_cents INTEGER NOT NULL DEFAULT 0
    CHECK (refunded_amount_cents >= 0 AND refunded_amount_cents <= amount_cents);
ALTER TABLE billing_orders
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE billing_orders
  ADD COLUMN IF NOT EXISTS failed_at TIMESTAMPTZ;
ALTER TABLE billing_orders
  ADD COLUMN IF NOT EXISTS last_refund_at TIMESTAMPTZ;
ALTER TABLE billing_orders
  ADD COLUMN IF NOT EXISTS last_reversed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS billing_order_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES billing_orders(id) ON DELETE RESTRICT,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  subject_ref TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('refund', 'reversal')),
  points INTEGER NOT NULL CHECK (points > 0),
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 2 AND 500),
  idempotency_key TEXT NOT NULL UNIQUE,
  actor_id UUID,
  actor_role TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS billing_order_refunds_order_idx
  ON billing_order_refunds (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS billing_order_refunds_user_idx
  ON billing_order_refunds (user_id, created_at DESC);

DROP TRIGGER IF EXISTS billing_order_refunds_immutable
  ON billing_order_refunds;
CREATE TRIGGER billing_order_refunds_immutable
  BEFORE UPDATE OR DELETE ON billing_order_refunds
  FOR EACH ROW EXECUTE FUNCTION ai_recruit_prevent_mutation();

CREATE TABLE IF NOT EXISTS account_deletions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_ref TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('seeker', 'recruiter')),
  retained_orders INTEGER NOT NULL DEFAULT 0 CHECK (retained_orders >= 0),
  retained_credit_transactions INTEGER NOT NULL DEFAULT 0
    CHECK (retained_credit_transactions >= 0),
  retained_audit_logs INTEGER NOT NULL DEFAULT 0
    CHECK (retained_audit_logs >= 0),
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS account_deletions_subject_idx
  ON account_deletions (subject_ref);

-- 账户注销时需要把不可变财务/审计记录中的用户引用置空以去标识化，
-- 但除此之外仍禁止修改/删除这些记录。该开关只能由受控注销事务显式打开。
CREATE OR REPLACE FUNCTION ai_recruit_prevent_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_setting('app.allow_financial_delete', true) = 'on' THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE'
     AND current_setting('app.allow_account_deletion', true) = 'on' THEN
    IF TG_TABLE_NAME = 'audit_logs'
       AND NEW.actor_user_id IS NULL
       AND (to_jsonb(NEW) - 'actor_user_id') = (to_jsonb(OLD) - 'actor_user_id') THEN
      RETURN NEW;
    END IF;
    IF TG_TABLE_NAME IN ('ai_credit_transactions', 'billing_order_refunds')
       AND NEW.user_id IS NULL
       AND (to_jsonb(NEW) - 'user_id') = (to_jsonb(OLD) - 'user_id') THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'append-only table: % cannot be updated or deleted', TG_TABLE_NAME;
END;
$$;

CREATE TABLE IF NOT EXISTS product_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name TEXT NOT NULL CHECK (event_name IN (
    'page_view_home',
    'register_started',
    'register_completed',
    'login_completed',
    'resume_uploaded',
    'ai_requested',
    'ai_completed',
    'ai_failed',
    'feedback_submitted',
    'plan_viewed',
    'interview_started',
    'order_created',
    'order_paid',
    'order_refunded',
    'invite_created',
    'limit_reached',
    'admin_action'
  )),
  visitor_id TEXT,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  subject_ref TEXT,
  role TEXT CHECK (role IS NULL OR role IN ('seeker', 'recruiter')),
  path TEXT,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_events_name_created_idx
  ON product_events (event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS product_events_user_created_idx
  ON product_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS product_events_created_idx
  ON product_events (created_at DESC);

CREATE TABLE IF NOT EXISTS ai_price_versions (
  version TEXT PRIMARY KEY,
  model_prices JSONB NOT NULL,
  source_url TEXT,
  notes TEXT,
  active BOOLEAN NOT NULL DEFAULT false,
  effective_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ai_price_versions_one_active_idx
  ON ai_price_versions (active) WHERE active;

INSERT INTO ai_price_versions (version, model_prices, source_url, notes, active)
VALUES (
  'deepseek-cny-2026-12-29',
  $json${
    "deepseek-flash": {
      "cachedInput": {"peak": 0.04, "offPeak": 0.02},
      "uncachedInput": {"peak": 2, "offPeak": 1},
      "output": {"peak": 8, "offPeak": 4}
    },
    "deepseek-v4-pro": {
      "cachedInput": {"peak": 0.3, "offPeak": 0.15},
      "uncachedInput": {"peak": 9, "offPeak": 4.5},
      "output": {"peak": 27, "offPeak": 13.5}
    }
  }$json$::jsonb,
  'https://api-docs.deepseek.com/quick_start/pricing',
  '第五阶段核验的内置价格版本；升级前需由运营复核官方价格。',
  true
)
ON CONFLICT (version) DO NOTHING;
