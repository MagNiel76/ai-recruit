CREATE TABLE IF NOT EXISTS ai_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  attempt_no INTEGER NOT NULL CHECK (attempt_no BETWEEN 1 AND 3),
  feature TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN (
      'success',
      'validation_failed',
      'incomplete',
      'timeout',
      'aborted',
      'upstream_error',
      'error'
    )
  ),
  error_code TEXT,
  prompt_tokens INTEGER CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
  completion_tokens INTEGER CHECK (
    completion_tokens IS NULL OR completion_tokens >= 0
  ),
  total_tokens INTEGER CHECK (total_tokens IS NULL OR total_tokens >= 0),
  cached_tokens INTEGER CHECK (cached_tokens IS NULL OR cached_tokens >= 0),
  reasoning_tokens INTEGER CHECK (
    reasoning_tokens IS NULL OR reasoning_tokens >= 0
  ),
  usage_present BOOLEAN NOT NULL DEFAULT false,
  estimated_cost_cny NUMERIC(16, 8) CHECK (
    estimated_cost_cny IS NULL OR estimated_cost_cny >= 0
  ),
  currency TEXT,
  price_version TEXT,
  pricing_period TEXT CHECK (
    pricing_period IS NULL OR pricing_period IN ('peak', 'off_peak')
  ),
  duration_ms INTEGER NOT NULL CHECK (duration_ms >= 0),
  finish_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (request_id, attempt_no)
);

CREATE INDEX IF NOT EXISTS ai_usage_events_owner_created_idx
  ON ai_usage_events (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ai_usage_events_feature_created_idx
  ON ai_usage_events (feature, created_at DESC);

CREATE INDEX IF NOT EXISTS ai_usage_events_status_created_idx
  ON ai_usage_events (status, created_at DESC);

CREATE INDEX IF NOT EXISTS ai_usage_events_request_idx
  ON ai_usage_events (request_id);
