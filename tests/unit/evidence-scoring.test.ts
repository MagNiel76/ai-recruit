import assert from "node:assert/strict";
import test from "node:test";

import {
  MATCH_RULES_VERSION,
  computeMatchScoring,
  type MatchAnalysis,
  type MatchCriterion,
  type MatchCriterionStatus,
  type MatchDimensionKey,
} from "@/lib/matching/types";
import {
  evidenceExistsInSource,
  normalizeForEvidence,
} from "@/lib/server/evidence";

const DIMENSION_KEYS: MatchDimensionKey[] = [
  "skills",
  "responsibilities",
  "workExperience",
  "projectExperience",
  "educationAndBonus",
];

function criterion(status: MatchCriterionStatus): MatchCriterion {
  return {
    requirement: `要求-${status}`,
    status,
    note: "测试判断",
    jdEvidence: status === "not_applicable" ? [] : ["岗位原文"],
    resumeEvidence: [],
  };
}

function analysis(
  statuses: Partial<Record<MatchDimensionKey, MatchCriterionStatus[]>>,
): MatchAnalysis {
  const dimensions = Object.fromEntries(
    DIMENSION_KEYS.map((key) => [
      key,
      {
        summary: "测试维度",
        criteria: (statuses[key] ?? ["matched"]).map(criterion),
      },
    ]),
  ) as MatchAnalysis["dimensions"];
  return {
    summary: "测试匹配",
    dimensions,
    strengths: [],
    gaps: [],
    verificationItems: [],
  };
}

test("证据归一化处理空白、零宽字符、项目符号、引号与全角字符", () => {
  const normalized = normalizeForEvidence(
    "● “SQL”与\u200b ＰＹＴＨＯＮ\n分析",
  );
  assert.equal(normalized, "\"sql\"与python分析");
  assert.equal(
    evidenceExistsInSource(
      "负责 SQL 与 Python 分析",
      normalizeForEvidence("• 负责　SQL 与 Python 分析"),
    ),
    true,
  );
  assert.equal(
    evidenceExistsInSource("负责 Rust 开发", normalizeForEvidence("负责 SQL 开发")),
    false,
  );
});

test("全部维度均为匹配时得到 100 分强匹配", () => {
  const scoring = computeMatchScoring(analysis({}));
  assert.equal(scoring.rulesVersion, MATCH_RULES_VERSION);
  assert.equal(scoring.overallScore, 100);
  assert.equal(scoring.matchLevel, "strong");
  assert.equal(scoring.dimensionScores.skills.score, 100);
  assert.equal(scoring.weights.skills, 0.3);
  assert.match(scoring.formula, /维度分/);
});

test("不适用项不计入维度均值，全部不适用的维度不参与综合分", () => {
  const scoring = computeMatchScoring(
    analysis({
      skills: ["not_applicable"],
      responsibilities: ["matched"],
      workExperience: ["matched"],
      projectExperience: ["matched"],
      educationAndBonus: ["matched"],
    }),
  );
  assert.equal(scoring.dimensionScores.skills.score, null);
  assert.equal(scoring.dimensionScores.skills.applicableCount, 0);
  assert.equal(scoring.dimensionScores.skills.notApplicableCount, 1);
  assert.equal(scoring.overallScore, 100);
});

test("五维权重、状态计分和综合分按固定规则复算", () => {
  const scoring = computeMatchScoring(
    analysis({
      skills: ["matched", "partial", "gap", "unverified", "not_applicable"],
      responsibilities: ["matched", "gap"],
      workExperience: ["matched", "matched"],
      projectExperience: ["matched", "partial"],
      educationAndBonus: ["not_applicable"],
    }),
  );
  assert.equal(scoring.dimensionScores.skills.score, 38);
  assert.equal(scoring.dimensionScores.responsibilities.score, 50);
  assert.equal(scoring.dimensionScores.workExperience.score, 100);
  assert.equal(scoring.dimensionScores.projectExperience.score, 75);
  assert.equal(scoring.dimensionScores.educationAndBonus.score, null);
  assert.equal(scoring.overallScore, 61);
  assert.equal(scoring.matchLevel, "moderate");
  assert.deepEqual(scoring.statusCredits, {
    matched: 1,
    partial: 0.5,
    gap: 0,
    unverified: 0,
  });
});
