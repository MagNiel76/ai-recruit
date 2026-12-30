import {
  extractDateRanges,
  extractFirstDateRange,
  stripDateRanges,
  summarizeWorkTimeline,
  type ParsedDateRange,
} from "./dates";
import type {
  ResumeBasicInfo,
  ResumeEducation,
  ResumeProjectExperience,
  ResumeStructuredData,
  ResumeWorkExperience,
  YearsOfExperience,
} from "./types";

type SectionKey =
  | "header"
  | "basic"
  | "summary"
  | "education"
  | "work"
  | "project"
  | "skills"
  | "other";

const sectionAliases: Array<{
  key: Exclude<SectionKey, "header">;
  pattern: RegExp;
}> = [
  {
    key: "education",
    pattern:
      /^(?:(?:教育经历|教育背景|学历背景|学习经历|教育信息|教育)(?:education|educationexperience|educationalbackground|academicbackground)?|education|educationexperience|educationalbackground|academicbackground)$/i,
  },
  {
    key: "work",
    pattern:
      /^(?:(?:工作经历|工作经验|职业经历|工作履历|实习经历)(?:workexperience|professionalexperience|employmenthistory|employment|experience)?|workexperience|professionalexperience|employmenthistory|employment|experience)$/i,
  },
  {
    key: "project",
    pattern:
      /^(?:(?:项目经历|项目经验|主要项目|项目实践)(?:projectexperience|projects?)?|projects?|projectexperience)$/i,
  },
  {
    key: "skills",
    pattern:
      /^(?:(?:专业技能|技能特长|技能清单|核心技能|技能|技术栈)(?:technicalskills|professionalskills|coreskills|skills?)?|skills?|technicalskills|professionalskills|coreskills|competencies)$/i,
  },
  {
    key: "basic",
    pattern:
      /^(?:(?:基本信息|个人信息|个人资料|联系方式)(?:basicinformation|personalinformation|contactinformation|contact)?|basicinfo|personalinfo|basicinformation|personalinformation|contactinformation|contact)$/i,
  },
  {
    key: "summary",
    pattern:
      /^(?:(?:个人简介|个人总结|职业概述|自我介绍|自我评价|个人评价|求职意向|关于我)(?:summary|profile|aboutme|objective)?|summary|profile|aboutme|objective)$/i,
  },
  {
    key: "other",
    pattern:
      /^(?:(?:获奖经历|获奖情况|荣誉奖项|荣誉证书|证书|资格证书|语言能力|技能证书|兴趣爱好|培训经历|出版物)(?:certificates?|awards?|honors?|languages?|interests?|hobbies?|publications?)?|certificates?|certifications?|awards?|honors?|languages?|interests?|hobbies?|publications?)$/i,
  },
];

const cityPattern =
  /(北京|上海|广州|深圳|杭州|成都|武汉|南京|苏州|西安|重庆|长沙|青岛|厦门|天津|郑州|合肥|宁波|无锡|佛山|东莞|珠海|中山|福州|济南|昆明|大连|沈阳|哈尔滨|长春|石家庄|南昌|贵阳|南宁|海口|兰州|太原|乌鲁木齐|呼和浩特|香港|澳门|台北|远程)/;

const rolePattern =
  /(设计师|工程师|经理|主管|总监|专员|分析师|研究员|顾问|负责人|运营|开发|架构师|实习生|助理|总裁|CEO|CTO|COO|CFO|成员|编辑|策划|文案|销售|测试|运维|实施|交付|教师|讲师|会计|律师|designer|engineer|manager|analyst|developer|researcher|lead|intern|director|consultant|specialist|architect)/i;

// 角色使用完整称谓匹配，避免把“运营中台建设”等项目名称片段误识别为角色。
const roleTitlePattern =
  /^(?:(?:高级|资深|首席|初级|中级|助理|实习|项目|技术|产品|设计|研发|前端|后端|全栈|核心|主要|执行|运营|市场|品牌|内容|数据|测试|实施|交付|团队|课题|子项目|UI|UX|交互|视觉|用户研究|用户体验|文案|新媒体|活动|渠道|销售|人力|财务|Java|Python|算法|系统|网络|安全|运维|数据库|开发)*?(?:负责人|经理|主管|总监|成员|参与者|开发|工程师|设计师|分析师|研究员|顾问|架构师|策划|编辑|运营|助理|实习生|组长|队长|专员|总裁|CEO|CTO|COO|CFO|owner|lead|core member))$/i;

const companyCuePattern =
  /(有限公司|有限责任公司|股份有限公司|集团有限公司|公司|集团|银行|研究院|研究所|事务所|工作室|学院|大学|医院|中心|厂|Inc\.?|Ltd\.?|LLC|Corp\.?|Company)/i;

const companyOnlyLinePattern =
  /^[\u4e00-\u9fa5A-Za-z0-9（）()·\-]{2,40}(?:有限公司|有限责任公司|股份有限公司|集团有限公司|公司|集团|银行|研究院|研究所|事务所|工作室|学院|大学|医院|中心|厂|Inc\.?|Ltd\.?|LLC|Corp\.?|Company)$/i;

const descriptionStartPattern =
  /^(?:负责|主导|参与|协助|完成|通过|推动|搭建|管理|统筹|带领|协同|牵头|制定|执行|撰写|对接|维护|支持|分析|优化|提升|降低|获得|荣获|独立|配合|跟进|组织|策划|编辑|运营|设计|开发|测试|实施|交付)/;

const skillDictionary = [
  "用户研究",
  "设计系统",
  "B 端产品",
  "交互设计",
  "信息架构",
  "原型设计",
  "数据分析",
  "跨团队协作",
  "需求管理",
  "产品规划",
  "需求分析",
  "项目管理",
  "用户访谈",
  "可用性测试",
  "Figma",
  "Sketch",
  "Python",
  "SQL",
  "React",
  "TypeScript",
  "Node.js",
  "AI 产品",
  "前端架构",
  "微前端",
  "商业分析",
  "用户增长",
  "活动策划",
  "内容运营",
  "工程化",
];

const degreeWords =
  /(博士研究生|博士|硕士研究生|硕士|研究生|本科|学士|大专|专科|高中|PhD|Ph\.?D|Master|Bachelor|MBA)/i;

function cleanTextLine(line: string) {
  return line
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\u00a0/g, " ")
    .trim();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectSectionHeading(
  rawLine: string,
): { key: SectionKey; inlineContent: string | null } | null {
  const cleaned = rawLine
    .replace(/^[\s#>*•●▪▫■□◆◇·\-–—]+/, "")
    .replace(/^[（(]?[一二三四五六七八九十\d]+[）)、.．]\s*/, "")
    .replace(/\*\*/g, "")
    .trim();
  if (!cleaned || cleaned.length > 46) return null;

  let headingPart = cleaned;
  let inlineContent: string | null = null;
  const inlineMatch = cleaned.match(/^([^：:]{1,36})[：:]\s*(.+)$/);
  if (inlineMatch) {
    headingPart = inlineMatch[1].trim();
    inlineContent = inlineMatch[2].trim();
  }

  headingPart = headingPart.replace(/[：:]\s*$/, "").trim();
  const compact = headingPart
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/[\s|｜/\\·•_\-–—]+/g, "")
    .toLowerCase();
  if (!compact) return null;

  for (const alias of sectionAliases) {
    if (alias.pattern.test(compact)) {
      return { key: alias.key, inlineContent };
    }
  }

  return null;
}

function splitLineIntoSections(text: string) {
  const sections: Record<SectionKey, string[]> = {
    header: [],
    basic: [],
    summary: [],
    education: [],
    work: [],
    project: [],
    skills: [],
    other: [],
  };
  let current: SectionKey = "header";

  for (const rawLine of text.split(/\r?\n/)) {
    const line = cleanTextLine(rawLine);
    if (!line) continue;

    const heading = detectSectionHeading(line);
    if (heading) {
      current = heading.key;
      if (
        heading.inlineContent &&
        heading.key !== "summary" &&
        heading.key !== "other"
      ) {
        sections[heading.key].push(heading.inlineContent);
      }
      continue;
    }

    sections[current].push(line);
  }

  return sections;
}

function findLabeledValue(lines: string[], labels: string[]) {
  const pattern = new RegExp(
    `(?:^|[\\s|｜,，;；])(?:${labels.map(escapeRegExp).join("|")})\\s*[:：]\\s*([^|｜;；\\n]+)`,
    "i",
  );

  for (const line of lines) {
    const match = line.match(pattern);
    if (!match) continue;
    let value = match[1].trim();
    const nextLabel = value.search(
      /\s+(?=[\u4e00-\u9fa5A-Za-z][\u4e00-\u9fa5A-Za-z /-]{0,12}[:：])/,
    );
    if (nextLabel >= 0) value = value.slice(0, nextLabel).trim();
    if (value) return value;
  }

  return null;
}

function extractEmail(text: string) {
  return (
    text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.trim() ?? null
  );
}

function extractPhone(text: string) {
  const match = text.match(
    /(?:\+?86[-\s]?)?1[3-9]\d[-\s]?\d{4}[-\s]?\d{4}/,
  );
  if (match) return match[0].replace(/\s+/g, " ").trim();

  const landline = text.match(/0\d{2,3}[-\s]\d{7,8}/);
  return landline ? landline[0].trim() : null;
}

function extractLinks(text: string) {
  const matches =
    text.match(
      /https?:\/\/[^\s<>"'，。；）)]+|(?:www\.)[A-Za-z0-9.-]+\.[A-Za-z]{2,}[^\s<>"'，。；）)]*/g,
    ) ?? [];
  return Array.from(new Set(matches.map((link) => link.replace(/[.,;]+$/, "")))).slice(
    0,
    4,
  );
}

function looksLikeName(value: string) {
  const compact = value.trim();
  if (!compact || compact.length > 32) return false;
  if (
    /^(?:个人简历|简历|求职简历|resume|curriculumvitae|cv)$/i.test(
      compact.replace(/\s+/g, ""),
    )
  ) {
    return false;
  }
  if (cityPattern.test(compact) && compact.length > 4) return false;

  const chinese = compact.match(/^[\u4e00-\u9fa5]{2,4}$/);
  if (chinese) {
    return !detectSectionHeading(compact) && !rolePattern.test(compact);
  }

  const ethnic = compact.match(
    /^[\u4e00-\u9fa5]{2,8}[·•][\u4e00-\u9fa5]{2,8}$/,
  );
  if (ethnic) return true;

  return (
    /^[A-Za-z][A-Za-z .'-]{1,38}$/.test(compact) &&
    !rolePattern.test(compact)
  );
}

function findNameCandidate(headerLines: string[]) {
  const candidates: string[] = [];
  for (const line of headerLines.slice(0, 6)) {
    const tokens = line
      .split(/\s*[|｜]\s*|\t+|\s+/)
      .map((token) => token.trim())
      .filter(Boolean);
    for (const token of tokens.slice(0, 3)) {
      if (looksLikeName(token)) {
        candidates.push(token);
        break;
      }
    }
    if (candidates.length > 0) break;
  }
  return candidates[0] ?? null;
}

function extractLocation(lines: string[]) {
  const labeled = findLabeledValue(lines, [
    "所在城市",
    "现居地",
    "现居住地",
    "居住地",
    "所在地",
    "城市",
    "地址",
    "Location",
    "City",
  ]);
  if (labeled) {
    const value = labeled.split(/[|｜,，;；]/)[0].trim();
    return value.length > 24 ? value.slice(0, 24) : value;
  }

  for (const line of lines) {
    const match = line.match(cityPattern);
    if (match) return match[1];
  }
  return null;
}

function parseBasicInfo(sections: Record<SectionKey, string[]>, text: string) {
  const infoLines = [...sections.header, ...sections.basic];
  const labeledName = findLabeledValue(infoLines, ["姓名", "Name"]);
  const name = labeledName
    ? labeledName.split(/\s+/)[0]
    : findNameCandidate(sections.header);

  const basicInfo: ResumeBasicInfo = {
    name,
    email: extractEmail(text),
    phone: extractPhone(text),
    location: extractLocation(infoLines),
    links: extractLinks(text),
  };
  return basicInfo;
}

function isBulletLine(line: string) {
  return /^[\s\-–—•●▪▫■□◆◇*·]+/.test(line);
}

function splitEntriesByDate(lines: string[]) {
  const entries: string[][] = [];
  let current: string[] = [];

  for (const line of lines) {
    const hasDate = extractFirstDateRange(line) !== null;
    if (current.length > 0 && hasDate && !isBulletLine(line)) {
      entries.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }

  if (current.length > 0) entries.push(current);
  return entries;
}

type WorkSegmentation = "date" | "heuristic" | "unsegmented";

type SegmentedWorkEntry = {
  lines: string[];
  segmentation: WorkSegmentation;
};

function looksLikeUndatedWorkHeader(line: string) {
  const trimmed = cleanTextLine(line);
  if (!trimmed || isBulletLine(trimmed)) return false;
  if (extractFirstDateRange(trimmed)) return false;
  if (trimmed.length > 60 || /[。；;，,]/.test(trimmed)) return false;
  if (/^(?:公司|公司名称|单位|雇主|Company|Employer)\s*[:：]/i.test(trimmed)) {
    return true;
  }
  if (descriptionStartPattern.test(trimmed)) return false;
  if (!companyCuePattern.test(trimmed)) return false;
  if (rolePattern.test(trimmed)) return true;
  return companyOnlyLinePattern.test(trimmed);
}

function looksLikeDescriptionEntryLine(line: string) {
  const trimmed = cleanTextLine(line);
  if (!trimmed || extractFirstDateRange(trimmed)) return false;
  return (
    isBulletLine(line) ||
    descriptionStartPattern.test(trimmed) ||
    trimmed.length > 28 ||
    /[。；;，,]/.test(trimmed)
  );
}

function looksLikeRoleOnlyWorkHeader(
  line: string,
  nextLine: string,
  currentLines: string[],
) {
  const role = extractStandaloneRole(
    line,
    roleTitlePattern,
    /^(?:职位|岗位|职务|担任职位|Role|Position)\s*[:：]\s*/i,
  );
  if (!role) return false;
  if (currentLines.length === 0) return true;
  if (!currentLines.some(looksLikeDescriptionEntryLine)) return false;
  return Boolean(nextLine) && looksLikeDescriptionEntryLine(nextLine);
}

function splitWorkEntries(lines: string[]): SegmentedWorkEntry[] {
  const entries: SegmentedWorkEntry[] = [];
  let current: string[] = [];
  let currentSegmentation: WorkSegmentation = "unsegmented";
  const hasAnyDateRange = lines.some(
    (line) => extractFirstDateRange(line) !== null,
  );

  function flush() {
    if (current.length === 0) return;
    entries.push({ lines: current, segmentation: currentSegmentation });
    current = [];
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const hasDateHeader =
      extractFirstDateRange(line) !== null && !isBulletLine(line);
    const hasUndatedHeader =
      !hasDateHeader && looksLikeUndatedWorkHeader(line);
    const hasRoleOnlyHeader =
      !hasDateHeader &&
      !hasUndatedHeader &&
      looksLikeRoleOnlyWorkHeader(line, lines[index + 1] ?? "", current);
    const startsNewEntry =
      hasDateHeader || hasUndatedHeader || hasRoleOnlyHeader;

    if (current.length > 0 && startsNewEntry) flush();

    if (current.length === 0) {
      currentSegmentation = hasDateHeader
        ? "date"
        : hasUndatedHeader || hasRoleOnlyHeader
          ? "heuristic"
          : hasAnyDateRange
            ? "heuristic"
            : "unsegmented";
    }
    current.push(line);
  }

  flush();
  return entries;
}

function extractStandaloneRole(
  line: string,
  matcher: RegExp,
  labelPattern: RegExp,
) {
  const cleaned = cleanTextLine(line);
  if (!cleaned || isBulletLine(cleaned)) return null;
  if (extractFirstDateRange(cleaned)) return null;
  if (/[。；;，,]/.test(cleaned)) return null;

  const value = cleaned.replace(labelPattern, "").trim();
  if (!value || value.length > 24) return null;
  if (!matcher.test(value)) return null;
  return value;
}

function splitHeaderTokens(text: string) {
  const stripped = stripDateRanges(text);
  if (!stripped) return [];
  const withSeparators = stripped
    .split(/\s*[|｜]\s*|\t+|\s*[•·]\s*/)
    .map((token) => token.trim())
    .filter(Boolean);
  if (withSeparators.length > 1) return withSeparators;
  return stripped
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function findPeriod(lines: string[]) {
  for (const line of lines) {
    const range = extractFirstDateRange(line);
    if (range) return range.raw;
  }
  return null;
}

function findHeaderLineIndex(lines: string[]) {
  return lines.findIndex((line) => stripDateRanges(line).trim().length > 0);
}

function cleanDescriptionLine(line: string) {
  return line
    .replace(/^[\s\-–—•●▪▫■□◆◇*·]+/, "")
    .replace(
      /^(?:工作内容|工作职责|主要职责|项目描述|项目内容|职责描述|描述)\s*[:：]\s*/i,
      "",
    )
    .trim();
}

function buildDescription(
  lines: string[],
  headerIndex: number,
  metadataPattern: RegExp,
  excludedIndexes: number[] = [],
) {
  return lines
    .filter(
      (_, index) =>
        index !== headerIndex && !excludedIndexes.includes(index),
    )
    .filter((line) => {
      if (extractFirstDateRange(line) && !stripDateRanges(line).trim()) {
        return false;
      }
      return !metadataPattern.test(line);
    })
    .map(cleanDescriptionLine)
    .filter(Boolean)
    .slice(0, 12)
    .map((line) => (line.length > 500 ? `${line.slice(0, 500)}…` : line));
}

function parseEducationEntries(
  entries: string[][],
): ResumeEducation[] {
  return entries
    .map((entry, index) => {
      const lines = entry.map(cleanTextLine).filter(Boolean);
      const joined = lines.join(" ");
      if (!joined) return null;

      const period = findPeriod(lines);
      const strippedLines = lines
        .map((line) => stripDateRanges(line))
        .filter(Boolean);
      const tokens = strippedLines.flatMap((line) =>
        line
          .split(/\s*[|｜]\s*|\t+|\s*[•·]\s*|\s+/)
          .map((token) => token.trim())
          .filter(Boolean),
      );

      const schoolToken =
        tokens.find((token) =>
          /(大学|学院|学校|研究院|研究所|university|college|institute|school)/i.test(
            token,
          ),
        ) ?? null;
      const labeledSchool = findLabeledValue(lines, [
        "学校",
        "院校",
        "毕业院校",
        "School",
        "University",
      ]);
      const school = labeledSchool ?? schoolToken;

      const labeledDegree = findLabeledValue(lines, ["学历", "学位", "Degree"]);
      const degreeMatch = joined.match(degreeWords);
      const degree = normalizeDegree(labeledDegree ?? degreeMatch?.[0] ?? null);

      const labeledMajor = findLabeledValue(lines, ["专业", "Major"]);
      let major = labeledMajor;
      if (!major) {
        const majorParts = tokens
          .filter((token) => token !== schoolToken)
          .map((token) =>
            token
              .replace(degreeWords, "")
              .replace(/[（()）]/g, "")
              .trim(),
          )
          .filter(
            (token) =>
              token.length >= 2 &&
              token.length <= 30 &&
              !/^(?:全日制|统招|非全日制|GPA|排名|荣誉|奖学金|优秀毕业生)$/i.test(
                token,
              ),
          );
        major = majorParts.length > 0 ? majorParts.slice(0, 2).join(" ") : null;
      }

      if (!school && !degree && !major && !period) return null;

      return {
        id: `education-${index + 1}`,
        school,
        major,
        degree,
        period,
      } satisfies ResumeEducation;
    })
    .filter((item): item is ResumeEducation => item !== null);
}

function normalizeDegree(raw: string | null) {
  if (!raw) return null;
  if (/博士|PhD|Ph\.?D/i.test(raw)) return "博士";
  if (/硕士|研究生|Master|MBA/i.test(raw)) return "硕士";
  if (/本科|学士|Bachelor/i.test(raw)) return "本科";
  if (/大专|专科/.test(raw)) return "大专";
  if (/高中/.test(raw)) return "高中";
  return raw.trim();
}

function parseWorkEntries(
  entries: SegmentedWorkEntry[],
): ResumeWorkExperience[] {
  return entries
    .map((entry, index) => {
      const lines = entry.lines.map(cleanTextLine).filter(Boolean);
      if (lines.length === 0) return null;
      const rawText = lines.join("\n");

      const period = findPeriod(lines);
      const headerIndex = findHeaderLineIndex(lines);
      const headerLine = headerIndex >= 0 ? lines[headerIndex] : "";
      const tokens = splitHeaderTokens(headerLine);

      let company = findLabeledValue(lines, [
        "公司",
        "公司名称",
        "单位",
        "雇主",
        "Company",
        "Employer",
      ]);
      let role = findLabeledValue(lines, [
        "职位",
        "岗位",
        "职务",
        "担任职位",
        "Role",
        "Position",
      ]);

      const headerRoleOnly =
        headerIndex >= 0
          ? extractStandaloneRole(
              headerLine,
              roleTitlePattern,
              /^(?:职位|岗位|职务|担任职位|Role|Position)\s*[:：]\s*/i,
            )
          : null;
      if (headerRoleOnly && !role) {
        role = headerRoleOnly;
      }

      if (
        entry.segmentation !== "unsegmented" &&
        !headerRoleOnly &&
        !company &&
        tokens.length > 0
      ) {
        const roleIndex = tokens.findIndex(
          (token, tokenIndex) => tokenIndex > 0 && rolePattern.test(token),
        );
        if (roleIndex > 0) {
          role = role ?? tokens[roleIndex];
          company = tokens.find((_, tokenIndex) => tokenIndex !== roleIndex) ?? null;
        } else {
          company = tokens[0];
          role = role ?? (tokens.length > 1 ? tokens.slice(1).join(" ") : null);
        }
      }

      let roleLineIndex = -1;
      if (!role && headerIndex >= 0) {
        const nextLine = lines[headerIndex + 1];
        if (nextLine) {
          const standaloneRole = extractStandaloneRole(
            nextLine,
            roleTitlePattern,
            /^(?:职位|岗位|职务|担任职位|Role|Position)\s*[:：]\s*/i,
          );
          if (standaloneRole) {
            role = standaloneRole;
            roleLineIndex = headerIndex + 1;
          }
        }
      }

      const description = buildDescription(
        lines,
        headerIndex,
        /^(?:公司|公司名称|单位|雇主|职位|岗位|职务|担任职位|Company|Employer|Role|Position)\s*[:：]/i,
        roleLineIndex >= 0 ? [roleLineIndex] : [],
      );

      if (!company && !role && !period && description.length === 0) return null;

      const reviewReasons: string[] = [];
      if (entry.segmentation === "heuristic") {
        reviewReasons.push("缺少日期，已根据公司或职位标题推断分段");
      } else if (entry.segmentation === "unsegmented") {
        reviewReasons.push(
          "缺少明确的日期与经历标题，当前整段内容可能包含多段经历",
        );
      }
      if (!company) reviewReasons.push("公司名称未识别");
      if (!role) reviewReasons.push("职位名称未识别");
      if (!period) reviewReasons.push("工作时间未识别");

      return {
        id: `work-${index + 1}`,
        company,
        role,
        period,
        description,
        rawText,
        needsReview: reviewReasons.length > 0,
        reviewReasons,
      } satisfies ResumeWorkExperience;
    })
    .filter((item): item is ResumeWorkExperience => item !== null);
}

function parseProjectEntries(entries: string[][]): ResumeProjectExperience[] {
  return entries
    .map((entry, index) => {
      const lines = entry.map(cleanTextLine).filter(Boolean);
      if (lines.length === 0) return null;
      const rawText = lines.join("\n");

      const period = findPeriod(lines);
      const headerIndex = findHeaderLineIndex(lines);
      const headerLine = headerIndex >= 0 ? lines[headerIndex] : "";
      const tokens = splitHeaderTokens(headerLine);

      let name = findLabeledValue(lines, [
        "项目名称",
        "项目名",
        "Project",
      ]);
      let role = findLabeledValue(lines, [
        "项目角色",
        "担任角色",
        "角色",
        "Role",
      ]);

      if (role) {
        if (tokens.length > 1 && tokens[tokens.length - 1] === role) {
          tokens.pop();
        }
      } else if (
        tokens.length > 1 &&
        roleTitlePattern.test(tokens[tokens.length - 1])
      ) {
        role = tokens[tokens.length - 1];
        tokens.pop();
      }

      let roleLineIndex = -1;
      if (!role && headerIndex >= 0) {
        const nextLine = lines[headerIndex + 1];
        if (nextLine) {
          const standaloneRole = extractStandaloneRole(
            nextLine,
            roleTitlePattern,
            /^(?:项目角色|担任角色|角色|Role)\s*[:：]\s*/i,
          );
          if (standaloneRole) {
            role = standaloneRole;
            roleLineIndex = headerIndex + 1;
          }
        }
      }

      if (!name && tokens.length > 0) {
        name = tokens.join(" ");
      }

      const description = buildDescription(
        lines,
        headerIndex,
        /^(?:项目名称|项目名|项目角色|担任角色|角色|Project|Role)\s*[:：]/i,
        roleLineIndex >= 0 ? [roleLineIndex] : [],
      );

      if (!name && !role && !period && description.length === 0) return null;

      const reviewReasons: string[] = [];
      if (!name) reviewReasons.push("项目名称未识别");
      if (!role) reviewReasons.push("项目角色未识别");
      if (!period) reviewReasons.push("项目时间未识别");

      return {
        id: `project-${index + 1}`,
        name,
        role,
        period,
        description,
        rawText,
        needsReview: reviewReasons.length > 0,
        reviewReasons,
      } satisfies ResumeProjectExperience;
    })
    .filter((item): item is ResumeProjectExperience => item !== null);
}

function normalizeSkillToken(rawToken: string) {
  return rawToken
    .replace(/^[\s\-–—•●▪▫■□◆◇*·]+/, "")
    .replace(
      /^(?:熟练掌握|熟练使用|熟练运用|熟悉|掌握|精通|了解|擅长|具备)\s*/,
      "",
    )
    .replace(/[。.;；]+$/, "")
    .trim();
}

function parseSkills(sectionLines: string[], fullText: string) {
  const skills: string[] = [];
  const seen = new Set<string>();

  function addSkill(raw: string) {
    const value = normalizeSkillToken(raw);
    if (!value || value.length > 40) return;
    const key = value.toLowerCase().replace(/\s+/g, "");
    if (!key || seen.has(key)) return;
    seen.add(key);
    skills.push(value);
  }

  for (const line of sectionLines) {
    let content = line;
    const labelMatch = content.match(
      /^(?:专业技能|技能特长|核心技能|技能清单|技能|技术栈|Skills?)\s*[:：]\s*/i,
    );
    if (labelMatch) content = content.slice(labelMatch[0].length);

    const categoryMatch = content.match(
      /^[\u4e00-\u9fa5A-Za-z /]{2,16}\s*[:：]\s*(.+)$/,
    );
    if (categoryMatch) content = categoryMatch[1];

    const parts = content
      .split(/[、,，;；/|｜]+/)
      .flatMap((part) =>
        part.includes(" ") && /[A-Za-z]/.test(part) && !/[、,，]/.test(part)
          ? [part]
          : part.split(/\s{2,}/),
      )
      .map((part) => part.trim())
      .filter(Boolean);

    if (parts.length === 1 && !/[、,，;；/|｜]/.test(content)) {
      const whitespaceParts = content.split(/\s+/).filter(Boolean);
      if (whitespaceParts.length > 1) {
        whitespaceParts.forEach(addSkill);
        continue;
      }
    }
    parts.forEach(addSkill);
  }

  if (skills.length === 0) {
    const compactText = fullText
      .toLowerCase()
      .replace(/\s+/g, "");
    for (const keyword of skillDictionary) {
      if (compactText.includes(keyword.toLowerCase().replace(/\s+/g, ""))) {
        addSkill(keyword);
      }
    }
  }

  return skills.slice(0, 40);
}

function extractStatedYears(text: string) {
  const chinese = text.match(
    /(\d+(?:\.\d+)?)\s*年(?:以上)?[^，。；\n]{0,12}?经验/,
  );
  if (chinese) {
    const value = Number(chinese[1]);
    if (Number.isFinite(value) && value > 0 && value <= 60) {
      return `约 ${value} 年`;
    }
  }

  const english = text.match(
    /(\d+(?:\.\d+)?)\+?\s*years?(?:\s+of)?\s+(?:relevant\s+|professional\s+|work\s+)?experience/i,
  );
  if (english) {
    const value = Number(english[1]);
    if (Number.isFinite(value) && value > 0 && value <= 60) {
      return `约 ${value} 年`;
    }
  }

  return null;
}

function determineYearsOfExperience(
  workExperience: ResumeWorkExperience[],
  fullText: string,
): YearsOfExperience {
  const ranges: ParsedDateRange[] = workExperience.flatMap((item) =>
    item.period ? extractDateRanges(item.period) : [],
  );
  const timeline = summarizeWorkTimeline(ranges);

  if (timeline.validRangeCount > 0 && timeline.years > 0) {
    return {
      value: timeline.years,
      label: `约 ${timeline.years} 年`,
      basis: `根据 ${timeline.validRangeCount} 段工作经历的时间区间估算，重叠时间已合并。`,
      source: "calculated",
      approximate: true,
    };
  }

  const stated = extractStatedYears(fullText);
  if (stated) {
    return {
      value: Number(stated.replace(/[^\d.]/g, "")),
      label: stated,
      basis: "从简历中的工作经验描述提取，起止时间未完整识别，建议人工核实。",
      source: "stated",
      approximate: true,
    };
  }

  return {
    value: null,
    label: "未能确定",
    basis:
      workExperience.length > 0
        ? "工作经历中缺少可识别的时间段，无法可靠计算工作年限。"
        : "未识别到工作经历，无法计算工作年限。",
    source: "unknown",
    approximate: true,
  };
}

export function parseStructuredResume(text: string): ResumeStructuredData {
  const sections = splitLineIntoSections(text);
  const basicInfo = parseBasicInfo(sections, text);
  const education = parseEducationEntries(
    splitEntriesByDate(sections.education),
  );
  const workExperience = parseWorkEntries(
    splitWorkEntries(sections.work),
  );
  const projectExperience = parseProjectEntries(
    splitEntriesByDate(sections.project),
  );
  const skills = parseSkills(sections.skills, text);
  const yearsOfExperience = determineYearsOfExperience(workExperience, text);

  return {
    basicInfo,
    education,
    workExperience,
    projectExperience,
    skills,
    yearsOfExperience,
  };
}
