export const AI_FEATURE_META = {
  recruiter_resume_analysis: {
    label: "招聘方 AI 简历深析",
    description: "对候选人简历生成带原文依据的深度分析。",
  },
  seeker_resume_diagnosis: {
    label: "求职者 AI 简历诊断",
    description: "对求职者自己的简历生成优势、风险与面试准备分析。",
  },
  jd_analysis: {
    label: "JD 分析",
    description: "解析岗位描述并生成结构化岗位画像。",
  },
  jd_reanalysis: {
    label: "JD 重新分析",
    description: "对已保存岗位重新生成分析版本。",
  },
  recruiter_match: {
    label: "招聘方人岗匹配",
    description: "候选人简历与招聘岗位的逐项证据匹配。",
  },
  resume_optimization: {
    label: "AI 简历优化",
    description: "为求职者生成逐段表达建议。",
  },
  seeker_match: {
    label: "求职者目标岗位匹配",
    description: "求职者简历与目标岗位的逐项证据匹配。",
  },
  interview_questions: {
    label: "模拟面试出题",
    description: "生成 5 道针对性模拟面试问题。",
  },
  interview_answer: {
    label: "模拟面试逐题反馈",
    description: "分析单题回答并生成反馈。",
  },
  interview_summary: {
    label: "模拟面试总结",
    description: "汇总整场模拟面试表现与练习计划。",
  },
} as const;

export type AiFeature = keyof typeof AI_FEATURE_META;

export const AI_FEATURE_KEYS = Object.keys(AI_FEATURE_META) as AiFeature[];

export function aiFeatureLabel(feature: string) {
  return AI_FEATURE_META[feature as AiFeature]?.label ?? "AI 功能";
}

export const AI_ATTEMPT_STATUS_META = {
  success: { label: "成功", tone: "emerald" as const },
  validation_failed: { label: "输出校验未通过", tone: "amber" as const },
  incomplete: { label: "输出不完整", tone: "amber" as const },
  timeout: { label: "超时", tone: "amber" as const },
  aborted: { label: "已取消", tone: "slate" as const },
  upstream_error: { label: "上游服务异常", tone: "amber" as const },
  error: { label: "调用失败", tone: "slate" as const },
} as const;

export type AiAttemptStatus = keyof typeof AI_ATTEMPT_STATUS_META;

export const DEEPSEEK_PRICING_SOURCE_URL =
  "https://api-docs.deepseek.com/zh-cn/quick_start/pricing/";
