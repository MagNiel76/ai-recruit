import {
  extractDateRanges,
  summarizeWorkTimeline,
} from "./dates";
import type {
  ResumeAnalysis,
  ResumeAnalysisItem,
  ResumeStructuredData,
} from "./types";

const degreeRank: Record<string, number> = {
  博士: 4,
  硕士: 3,
  本科: 2,
  大专: 1,
  高中: 0,
};

const actionKeywords = [
  "主导",
  "负责",
  "带领",
  "推动",
  "搭建",
  "优化",
  "提升",
  "从 0 到 1",
  "从0到1",
  "跨团队",
  "跨部门",
  "协作",
  "管理",
  "负责人",
];

const quantifiedPattern =
  /\d+(?:\.\d+)?\s*(?:%|％|倍|万|亿|元|人|个|项|次|天|小时|家|套|条|GB|TB|ms|秒|分钟|年|个月)/;

function truncate(text: string, maxLength = 170) {
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

function splitDescriptionLines(descriptions: string[]) {
  return descriptions
    .flatMap((line) => line.split(/[。；;]+/))
    .map((line) => line.trim())
    .filter((line) => line.length >= 6);
}

function pickHighestDegree(structured: ResumeStructuredData) {
  let best: (typeof structured.education)[number] | null = null;
  for (const education of structured.education) {
    if (
      education.degree &&
      (!best ||
        (degreeRank[education.degree] ?? -1) >
          (degreeRank[best.degree ?? ""] ?? -1))
    ) {
      best = education;
    }
  }
  return best;
}

export function analyzeResume(
  structured: ResumeStructuredData,
  fullText: string,
): ResumeAnalysis {
  const strengths: ResumeAnalysisItem[] = [];
  const highlights: ResumeAnalysisItem[] = [];
  const verificationItems: ResumeAnalysisItem[] = [];
  let strengthId = 0;
  let highlightId = 0;
  let verificationId = 0;

  const addStrength = (title: string, detail: string) => {
    strengthId += 1;
    strengths.push({ id: `strength-${strengthId}`, title, detail });
  };
  const addHighlight = (title: string, detail: string) => {
    highlightId += 1;
    highlights.push({ id: `highlight-${highlightId}`, title, detail });
  };
  const addVerification = (title: string, detail: string) => {
    verificationId += 1;
    verificationItems.push({
      id: `verification-${verificationId}`,
      title,
      detail,
    });
  };

  const { basicInfo, workExperience, projectExperience, skills } = structured;
  const years = structured.yearsOfExperience;
  const allDescriptions = [
    ...workExperience.flatMap((item) => item.description),
    ...projectExperience.flatMap((item) => item.description),
  ];

  // ---------- 候选人优势 ----------
  if (years.value !== null) {
    if (years.value >= 5) {
      addStrength(
        "工作年限较扎实",
        `根据简历中的时间信息估算约 ${years.value} 年工作经验，具备较完整的职业积累。`,
      );
    } else if (years.value >= 3) {
      addStrength(
        "具备一定工作积累",
        `根据简历中的时间信息估算约 ${years.value} 年工作经验，已形成一定的岗位实践基础。`,
      );
    }
  }

  const highestEducation = pickHighestDegree(structured);
  if (highestEducation?.degree) {
    const detailParts = [
      highestEducation.school,
      highestEducation.major,
      highestEducation.degree,
    ].filter(Boolean);
    addStrength(
      "教育背景清晰",
      `教育经历识别到：${detailParts.join(" · ")}，学历信息相对完整。`,
    );
  }

  if (skills.length >= 5) {
    addStrength(
      "专业技能覆盖较广",
      `识别到 ${skills.length} 项专业技能，包括${skills.slice(0, 3).join("、")}等。`,
    );
  } else if (skills.length > 0) {
    addStrength(
      "具备明确的专业技能",
      `识别到${skills.join("、")}等技能关键词。`,
    );
  }

  const quantifiedLines = allDescriptions.filter((line) =>
    quantifiedPattern.test(line),
  );
  if (quantifiedLines.length > 0) {
    addStrength(
      "有成果量化意识",
      `工作或项目描述中有 ${quantifiedLines.length} 处包含数字、比例或规模信息，便于进一步了解实际产出。`,
    );
  }

  const matchedActionKeywords = actionKeywords.filter((keyword) =>
    allDescriptions.some((line) => line.includes(keyword)),
  );
  if (matchedActionKeywords.length > 0) {
    addStrength(
      "具备项目推进与协作线索",
      `经历描述中出现“${matchedActionKeywords.slice(0, 4).join("、")}”等关键词，可作为进一步了解项目参与深度的切入点。`,
    );
  }

  if (projectExperience.length > 0) {
    addStrength(
      "有可展示的项目实践",
      `识别到 ${projectExperience.length} 段项目经历，可用于结合作品或面试进一步核实实际贡献。`,
    );
  }

  if (strengths.length === 0) {
    addStrength(
      "信息有限，建议人工评估",
      "当前规则未从简历中提取到足够完整的优势线索，请结合原简历内容进行人工判断。",
    );
  }

  // ---------- 经验亮点 ----------
  type HighlightCandidate = {
    title: string;
    detail: string;
    score: number;
    order: number;
  };
  const highlightCandidates: HighlightCandidate[] = [];
  let order = 0;

  function collectCandidates(
    context: string,
    descriptions: string[],
    prefix: string,
  ) {
    for (const line of splitDescriptionLines(descriptions)) {
      const quantified = quantifiedPattern.test(line);
      const action = actionKeywords.some((keyword) => line.includes(keyword));
      if (!quantified && !action) continue;
      order += 1;
      highlightCandidates.push({
        title: `${quantified ? "量化成果" : "经历亮点"} · ${context}`,
        detail: `${prefix}${truncate(line)}`,
        score: (quantified ? 2 : 0) + (action ? 1 : 0),
        order,
      });
    }
  }

  for (const item of workExperience) {
    const context =
      [item.company, item.role].filter(Boolean).join(" · ") || "工作经历";
    collectCandidates(context, item.description, "");
  }
  for (const item of projectExperience) {
    collectCandidates(item.name || item.role || "项目经历", item.description, "");
  }

  highlightCandidates
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, 3)
    .forEach((candidate) => addHighlight(candidate.title, candidate.detail));

  if (highlights.length === 0) {
    addHighlight(
      "缺少具体经历描述",
      "工作与项目经历中暂未识别到包含具体职责或成果的完整描述，建议人工阅读原简历确认。",
    );
  }

  // ---------- 待核实信息 ----------
  const missingBasicFields = [
    !basicInfo.name ? "姓名" : null,
    !basicInfo.email ? "邮箱" : null,
    !basicInfo.phone ? "电话" : null,
    !basicInfo.location ? "所在城市" : null,
  ].filter((field): field is string => field !== null);
  if (missingBasicFields.length > 0) {
    addVerification(
      "基本信息待补充",
      `未识别到：${missingBasicFields.join("、")}。建议对照原简历或联系候选人确认。`,
    );
  }

  const missingSections = [
    structured.education.length === 0 ? "教育经历" : null,
    workExperience.length === 0 ? "工作经历" : null,
    projectExperience.length === 0 ? "项目经历" : null,
    skills.length === 0 ? "专业技能" : null,
  ].filter((section): section is string => section !== null);
  if (missingSections.length > 0) {
    addVerification(
      "部分履历字段未识别",
      `未识别到：${missingSections.join("、")}。可能是简历未填写，或标题和排版不在当前规则覆盖范围内。`,
    );
  }

  const workNeedingReview = workExperience.filter((item) => item.needsReview);
  if (workNeedingReview.length > 0) {
    const positions = workExperience
      .map((item, index) => (item.needsReview ? `第 ${index + 1} 段` : null))
      .filter((position): position is string => position !== null)
      .join("、");
    const reasons = Array.from(
      new Set(workNeedingReview.flatMap((item) => item.reviewReasons)),
    ).join("；");
    addVerification(
      "工作经历需人工确认",
      `${positions}工作经历存在不确定信息：${reasons}。已保留对应原始文本，请对照原文确认分段和字段。`,
    );
  }

  const projectsNeedingReview = projectExperience.filter(
    (item) => item.needsReview,
  );
  if (projectsNeedingReview.length > 0) {
    const positions = projectExperience
      .map((item, index) => (item.needsReview ? `第 ${index + 1} 段` : null))
      .filter((position): position is string => position !== null)
      .join("、");
    const reasons = Array.from(
      new Set(projectsNeedingReview.flatMap((item) => item.reviewReasons)),
    ).join("；");
    addVerification(
      "项目经历需人工确认",
      `${positions}项目经历存在不确定信息：${reasons}。已保留对应原始文本，请对照原文确认项目名称、角色与描述。`,
    );
  }

  const missingPeriodCount = workExperience.filter(
    (item) => !item.period,
  ).length;
  if (missingPeriodCount > 0) {
    addVerification(
      "工作时间待核实",
      `有 ${missingPeriodCount} 段工作经历缺少可识别的时间段，工作年限结果仅供参考。`,
    );
  }

  const workRanges = workExperience.flatMap((item) =>
    item.period ? extractDateRanges(item.period) : [],
  );
  const timeline = summarizeWorkTimeline(workRanges);

  if (timeline.overlaps.length > 0) {
    addVerification(
      "工作时间存在重叠",
      `检测到 ${timeline.overlaps.length} 处工作时间重叠（例如：${timeline.overlaps[0].first} 与 ${timeline.overlaps[0].second}）。请确认是否为兼职、项目并行或日期填写有误。`,
    );
  }

  if (timeline.gaps.length > 0) {
    const gap = timeline.gaps[0];
    addVerification(
      "工作经历存在较长空档",
      `在 ${gap.after} 至 ${gap.before} 之间存在约 ${gap.months} 个月空档。若为学习、休息或其他安排，请在后续沟通中确认。`,
    );
  }

  if (
    structured.education.some(
      (item) => !item.school || !item.degree || !item.period,
    )
  ) {
    addVerification(
      "教育信息待核实",
      "部分教育经历缺少学校、学历或时间信息，建议对照原简历确认。",
    );
  }

  if (years.source === "stated") {
    addVerification(
      "工作年限来自简历自述",
      `识别到“${years.label}”的经验描述，但未能从工作经历中完整计算时间段，建议核实起止时间。`,
    );
  }

  if (years.source === "calculated" && years.value !== null) {
    addVerification(
      "工作年限为估算值",
      `根据工作经历起止月份估算为${years.label}，具体入职与离职时间建议人工核实。`,
    );
  }

  if (
    verificationItems.length === 0 &&
    fullText.replace(/\s+/g, "").length < 80
  ) {
    addVerification(
      "简历文本较少",
      "提取到的简历文字较少，可能影响规则识别完整度，建议查看原文。",
    );
  }

  if (verificationItems.length === 0) {
    addVerification(
      "暂未发现明显待核实项",
      "当前规则未发现明显字段缺失。关键经历、成果和时间仍建议在后续流程中人工核验。",
    );
  }

  return {
    strengths: strengths.slice(0, 4),
    highlights: highlights.slice(0, 3),
    verificationItems: verificationItems.slice(0, 6),
  };
}
