-- 将数据库功能配置与现有 AI 服务的最大输出上限对齐；enforce 模式下调用层会按此上限强制 cap。
UPDATE ai_feature_prices
SET max_output_tokens = CASE feature_code
  WHEN 'recruiter_resume_analysis' THEN 8192
  WHEN 'seeker_resume_diagnosis' THEN 8192
  WHEN 'jd_analysis' THEN 7000
  WHEN 'jd_reanalysis' THEN 7000
  WHEN 'recruiter_match' THEN 10500
  WHEN 'resume_optimization' THEN 5500
  WHEN 'seeker_match' THEN 10500
  WHEN 'interview_questions' THEN 2800
  WHEN 'interview_answer' THEN 2800
  WHEN 'interview_summary' THEN 2800
  ELSE max_output_tokens
END,
updated_at = now()
WHERE feature_code IN (
  'recruiter_resume_analysis',
  'seeker_resume_diagnosis',
  'jd_analysis',
  'jd_reanalysis',
  'recruiter_match',
  'resume_optimization',
  'seeker_match',
  'interview_questions',
  'interview_answer',
  'interview_summary'
);
