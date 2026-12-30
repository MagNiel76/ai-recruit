CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL CHECK (char_length(email) <= 320),
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  role TEXT NOT NULL CHECK (role IN ('seeker', 'recruiter')),
  title TEXT,
  company TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique
  ON users (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS resumes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'docx')),
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL CHECK (file_size >= 0),
  file_bytes BYTEA NOT NULL,
  extracted_text TEXT NOT NULL,
  character_count INTEGER NOT NULL CHECK (character_count >= 0),
  parsed_data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS resumes_owner_created_idx
  ON resumes (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id UUID NOT NULL UNIQUE REFERENCES resumes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  location TEXT,
  role_title TEXT,
  current_company TEXT,
  years_label TEXT,
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  stage TEXT NOT NULL DEFAULT 'new'
    CHECK (stage IN ('new', 'screening', 'interview', 'offer', 'archived')),
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS candidates_owner_updated_idx
  ON candidates (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS candidates_owner_favorite_idx
  ON candidates (owner_id, is_favorite);

CREATE TABLE IF NOT EXISTS jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  department TEXT,
  location TEXT,
  employment_type TEXT,
  salary_range TEXT,
  openings INTEGER NOT NULL DEFAULT 1 CHECK (openings BETWEEN 1 AND 100),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  raw_description TEXT NOT NULL,
  structured_profile JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS jobs_owner_updated_idx
  ON jobs (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (
    kind IN (
      'resume_deep',
      'jd_analysis',
      'resume_optimization',
      'interview_questions',
      'interview_answer',
      'interview_summary'
    )
  ),
  resume_id UUID REFERENCES resumes(id) ON DELETE CASCADE,
  candidate_id UUID REFERENCES candidates(id) ON DELETE CASCADE,
  job_id UUID REFERENCES jobs(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
  completion_tokens INTEGER NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
  total_tokens INTEGER NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  usage JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_analyses_owner_kind_created_idx
  ON ai_analyses (owner_id, kind, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_analyses_candidate_created_idx
  ON ai_analyses (candidate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_analyses_resume_created_idx
  ON ai_analyses (resume_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_analyses_job_created_idx
  ON ai_analyses (job_id, created_at DESC);

CREATE TABLE IF NOT EXISTS match_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('recruiter_candidate_job', 'seeker_resume_target')),
  candidate_id UUID REFERENCES candidates(id) ON DELETE CASCADE,
  resume_id UUID NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  job_id UUID REFERENCES jobs(id) ON DELETE CASCADE,
  target_title TEXT,
  target_description TEXT,
  overall_score INTEGER NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
  match_level TEXT NOT NULL CHECK (match_level IN ('strong', 'good', 'moderate', 'low')),
  dimension_scores JSONB NOT NULL,
  analysis JSONB NOT NULL,
  model TEXT NOT NULL,
  usage JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (
      kind = 'recruiter_candidate_job'
      AND candidate_id IS NOT NULL
      AND job_id IS NOT NULL
      AND target_title IS NULL
      AND target_description IS NULL
    )
    OR
    (
      kind = 'seeker_resume_target'
      AND candidate_id IS NULL
      AND job_id IS NULL
      AND target_title IS NOT NULL
      AND target_description IS NOT NULL
    )
  )
);

CREATE INDEX IF NOT EXISTS match_records_owner_created_idx
  ON match_records (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS match_records_candidate_created_idx
  ON match_records (candidate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS match_records_job_created_idx
  ON match_records (job_id, created_at DESC);
CREATE INDEX IF NOT EXISTS match_records_resume_created_idx
  ON match_records (resume_id, created_at DESC);

CREATE TABLE IF NOT EXISTS interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id UUID REFERENCES resumes(id) ON DELETE SET NULL,
  target_role TEXT NOT NULL,
  job_description TEXT,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary JSONB,
  overall_score INTEGER CHECK (overall_score BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'abandoned')),
  model TEXT,
  usage JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS interview_sessions_owner_created_idx
  ON interview_sessions (owner_id, created_at DESC);
