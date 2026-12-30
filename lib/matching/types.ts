import type { ResumeAiUsage } from "@/lib/resume-ai/types";

export const MATCH_RULES_VERSION = "weighted-evidence-v1";

export const MATCH_DIMENSION_DEFINITIONS = [
  {
    key: "skills",
    label: "核心技能匹配",
    weight: 0.3,
    description: "岗位明确要求的专业技能的覆盖程度与熟练度",
  },
  {
    key: "responsibilities",
    label: "岗位职责匹配",
    weight: 0.25,
    description: "过去职责与目标岗位核心职责的直接重合程度",
  },
  {
    key: "workExperience",
    label: "工作经历匹配",
    weight: 0.2,
    description: "行业、业务场景、岗位层级与职责范围的相关性",
  },
  {
    key: "projectExperience",
    label: "项目经验匹配",
    weight: 0.15,
    description: "项目角色、项目复杂度与岗位相关项目成果",
  },
  {
    key: "educationAndBonus",
    label: "教育背景与加分项",
    weight: 0.1,
    description: "学历专业要求与优先/加分条件的满足情况",
  },
] as const;

export type MatchDimensionKey =
  (typeof MATCH_DIMENSION_DEFINITIONS)[number]["key"];

export const MATCH_STATUS_CREDITS = {
  matched: 1,
  partial: 0.5,
  gap: 0,
  unverified: 0,
} as const;

export const MATCH_STATUS_META = {
  matched: { label: "匹配", credit: 1 },
  partial: { label: "部分匹配", credit: 0.5 },
  gap: { label: "能力差距", credit: 0 },
  unverified: { label: "待核实", credit: 0 },
  not_applicable: { label: "不适用", credit: null },
} as const;

export type MatchCriterionStatus =
  | keyof typeof MATCH_STATUS_META;

export type MatchWeights = Record<MatchDimensionKey, number>;
export type MatchStatusCredits = Record<
  Exclude<MatchCriterionStatus, "not_applicable">,
  number
>;

export type MatchCriterion = {
  requirement: string;
  status: MatchCriterionStatus;
  note: string;
  jdEvidence: string[];
  resumeEvidence: string[];
};

export type MatchDimension = {
  summary: string;
  criteria: MatchCriterion[];
};

export type MatchStrength = {
  title: string;
  detail: string;
  jdEvidence: string[];
  resumeEvidence: string[];
};

export type MatchGap = {
  title: string;
  detail: string;
  verificationSuggestion: string;
  improvementSuggestion: string;
  jdEvidence: string[];
  resumeEvidence: string[];
};

export type MatchVerificationItem = {
  item: string;
  reason: string;
  jdEvidence: string[];
  resumeEvidence: string[];
};

export type MatchAnalysis = {
  summary: string;
  dimensions: Record<MatchDimensionKey, MatchDimension>;
  strengths: MatchStrength[];
  gaps: MatchGap[];
  verificationItems: MatchVerificationItem[];
};

export type MatchLevel = "strong" | "good" | "moderate" | "low";

export const MATCH_LEVEL_META: Record<
  MatchLevel,
  { label: string; minScore: number; description: string }
> = {
  strong: {
    label: "强匹配",
    minScore: 85,
    description: "关键要求有直接证据，建议优先沟通",
  },
  good: {
    label: "较匹配",
    minScore: 75,
    description: "大部分关键要求匹配，建议进入面试核实",
  },
  moderate: {
    label: "部分匹配",
    minScore: 60,
    description: "存在部分匹配证据和明显差距，建议补充材料后再判断",
  },
  low: {
    label: "匹配度较低",
    minScore: 0,
    description: "核心要求证据不足或存在较大差距，建议谨慎评估",
  },
};

export type MatchDimensionScore = {
  score: number | null;
  weight: number;
  applicableCount: number;
  matchedCount: number;
  partialCount: number;
  gapCount: number;
  unverifiedCount: number;
  notApplicableCount: number;
};

export type MatchScoring = {
  rulesVersion: string;
  overallScore: number;
  matchLevel: MatchLevel;
  dimensionScores: Record<MatchDimensionKey, MatchDimensionScore>;
  weights: MatchWeights;
  statusCredits: MatchStatusCredits;
  formula: string;
};

export type MatchEvaluationData = {
  analysis: MatchAnalysis;
  scoring: MatchScoring;
  meta: {
    model: string;
    generatedAt: string;
    usage: ResumeAiUsage;
  };
};

export function computeMatchScoring(
  analysis: MatchAnalysis,
): MatchScoring {
  const weights = Object.fromEntries(
    MATCH_DIMENSION_DEFINITIONS.map((item) => [item.key, item.weight]),
  ) as MatchWeights;
  const dimensionScores = {} as Record<
    MatchDimensionKey,
    MatchDimensionScore
  >;
  let weightedTotal = 0;
  let usedWeight = 0;

  for (const definition of MATCH_DIMENSION_DEFINITIONS) {
    const criteria = analysis.dimensions[definition.key].criteria;
    const counts = {
      matched: 0,
      partial: 0,
      gap: 0,
      unverified: 0,
      not_applicable: 0,
    };
    for (const criterion of criteria) {
      counts[criterion.status] += 1;
    }
    const applicableCount =
      criteria.length - counts.not_applicable;
    const creditSum =
      counts.matched * MATCH_STATUS_CREDITS.matched +
      counts.partial * MATCH_STATUS_CREDITS.partial +
      counts.gap * MATCH_STATUS_CREDITS.gap +
      counts.unverified * MATCH_STATUS_CREDITS.unverified;
    const score =
      applicableCount > 0
        ? Math.round((creditSum / applicableCount) * 100)
        : null;
    dimensionScores[definition.key] = {
      score,
      weight: definition.weight,
      applicableCount,
      matchedCount: counts.matched,
      partialCount: counts.partial,
      gapCount: counts.gap,
      unverifiedCount: counts.unverified,
      notApplicableCount: counts.not_applicable,
    };
    if (score !== null) {
      weightedTotal += score * definition.weight;
      usedWeight += definition.weight;
    }
  }

  const overallScore =
    usedWeight > 0 ? Math.round(weightedTotal / usedWeight) : 0;
  const matchLevel: MatchLevel =
    overallScore >= MATCH_LEVEL_META.strong.minScore
      ? "strong"
      : overallScore >= MATCH_LEVEL_META.good.minScore
        ? "good"
        : overallScore >= MATCH_LEVEL_META.moderate.minScore
          ? "moderate"
          : "low";

  return {
    rulesVersion: MATCH_RULES_VERSION,
    overallScore,
    matchLevel,
    dimensionScores,
    weights,
    statusCredits: { ...MATCH_STATUS_CREDITS },
    formula:
      "每个维度内，匹配=1、部分匹配=0.5、差距/待核实=0，不适用项不计入；维度分=各项得分均值×100。综合分=Σ(维度分×固定权重)÷纳入计算的权重，四舍五入取整。",
  };
}
