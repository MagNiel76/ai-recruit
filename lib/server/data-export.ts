if (typeof window !== "undefined") {
  throw new Error("数据导出模块不能在浏览器中运行。");
}

import { query } from "./db";
import { ApiError } from "./http";

export async function exportUserData(userId: string, role: "seeker" | "recruiter") {
  const [
    profile,
    consents,
    resumes,
    candidates,
    jobs,
    analyses,
    matches,
    interviews,
    plans,
    lots,
    transactions,
    orders,
    usage,
    feedback,
    auditLogs,
    events,
  ] = await Promise.all([
    query(
      `SELECT id, email, name, role, title, company, email_verified_at,
              created_at, updated_at
       FROM users WHERE id = $1`,
      [userId],
    ),
    query(
      `SELECT consent_type, document_version, granted_at, withdrawn_at
       FROM user_consents WHERE user_id = $1 ORDER BY granted_at`,
      [userId],
    ),
    query(
      `SELECT id, title, file_name, file_type, mime_type, file_size,
              extracted_text, character_count, parsed_data, created_at, updated_at
       FROM resumes WHERE owner_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT id, resume_id, name, email, phone, location, role_title,
              current_company, years_label, skills, stage, is_favorite,
              created_at, updated_at
       FROM candidates WHERE owner_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT id, title, company, department, location, employment_type,
              salary_range, openings, status, raw_description, structured_profile,
              created_at, updated_at
       FROM jobs WHERE owner_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT id, kind, resume_id, candidate_id, job_id, model,
              total_tokens, usage, result, created_at
       FROM ai_analyses WHERE owner_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT id, kind, candidate_id, resume_id, job_id, target_title,
              target_description, overall_score, match_level, dimension_scores,
              analysis, model, usage, created_at
       FROM match_records WHERE owner_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT id, resume_id, target_role, job_description, questions, answers,
              summary, overall_score, status, model, usage, created_at, updated_at
       FROM interview_sessions WHERE owner_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT p.code, p.name, p.audience AS plan_type, p.status, p.monthly_points,
              upa.status AS assignment_status, upa.started_at, upa.expires_at
       FROM user_plan_assignments upa
       JOIN plans p ON p.id = upa.plan_id
       WHERE upa.user_id = $1 ORDER BY upa.created_at`,
      [userId],
    ),
    query(
      `SELECT id, source_type, source_ref, points_total, points_remaining,
              granted_at, expires_at, status, note
       FROM ai_credit_lots WHERE user_id = $1 ORDER BY granted_at`,
      [userId],
    ),
    query(
      `SELECT id, type, points_delta, feature_code, note, created_at
       FROM ai_credit_transactions WHERE user_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT id, order_no, order_type, plan_code, credit_pack_points,
              amount_cents, currency, status, payment_method, payment_ref, note,
              refunded_points, refunded_amount_cents, paid_at, created_at, updated_at
       FROM billing_orders WHERE user_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT request_id, attempt_no, feature, model, status, error_code,
              prompt_tokens, completion_tokens, total_tokens, cached_tokens,
              reasoning_tokens, estimated_cost_cny, currency, price_version,
              pricing_period, duration_ms, finish_reason, created_at
       FROM ai_usage_events WHERE owner_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT id, category, rating, message, page_path, contact_email,
              contact_consent, status, created_at, updated_at
       FROM feedback_submissions WHERE user_id = $1 ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT id, actor_role, action, target_type, target_id, metadata, created_at
       FROM audit_logs
       WHERE actor_user_id = $1 OR target_id = $1::text
       ORDER BY created_at`,
      [userId],
    ),
    query(
      `SELECT event_name, path, properties, created_at
       FROM product_events WHERE user_id = $1 ORDER BY created_at`,
      [userId],
    ),
  ]);
  const user = profile.rows[0];
  if (!user) throw new ApiError("USER_NOT_FOUND", "账号不存在。", 404);
  return {
    schemaVersion: "ai-recruit-export-v1",
    exportedAt: new Date().toISOString(),
    user,
    consents: consents.rows,
    resumes: resumes.rows.map((resume) => ({
      ...resume,
      fileDownloadPath:
        role === "recruiter"
          ? `/api/recruiters/resumes/${resume.id as string}/file`
          : `/api/job-seekers/resumes/${resume.id as string}/file`,
    })),
    candidates: candidates.rows,
    jobs: jobs.rows,
    aiAnalyses: analyses.rows,
    matches: matches.rows,
    interviews: interviews.rows,
    plans: plans.rows,
    creditLots: lots.rows,
    creditTransactions: transactions.rows,
    orders: orders.rows,
    aiUsageEvents: usage.rows,
    feedback: feedback.rows,
    auditLogs: auditLogs.rows,
    productEvents: events.rows,
    notes: {
      originalFiles:
        "原始上传文件的二进制不直接嵌入本 JSON；请使用每条简历的 fileDownloadPath 在登录状态下载。",
      credentials:
        "导出不包含密码哈希、会话 Cookie、MFA 密钥、恢复码、邮件令牌或管理员内部备注以外的密钥材料。",
      retention:
        "注销账号后会删除简历、岗位、候选人、匹配、面试、反馈等个人业务数据；订单、点数流水、退款与审计保留去标识化记录。",
    },
  };
}
