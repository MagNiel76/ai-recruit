export type ParsedDatePoint = {
  year: number;
  month: number;
};

export type ParsedDateRange = {
  raw: string;
  start: ParsedDatePoint;
  end: ParsedDatePoint | null;
  isCurrent: boolean;
};

export type WorkTimelineSummary = {
  totalMonths: number;
  years: number;
  validRangeCount: number;
  overlaps: Array<{ first: string; second: string }>;
  gaps: Array<{ months: number; after: string; before: string }>;
};

const MONTH_NAMES =
  "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?";

const DATE_TOKEN = `(?:\\d{4}\\s*[./年\\-]\\s*\\d{1,2}\\s*月?|(?:${MONTH_NAMES})\\.?\\s+\\d{4}|\\d{4})`;
const PRESENT_TOKEN = "(?:至今|现在|目前|present|current|now)(?![A-Za-z])";
const RANGE_SOURCE = `(${DATE_TOKEN})\\s*(?:-|–|—|~|～|至|到)\\s*(${DATE_TOKEN}|${PRESENT_TOKEN})`;

const monthMap: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function parseDatePoint(token: string): ParsedDatePoint | null {
  const value = token.trim();

  const numeric = value.match(/^(\d{4})\s*[./年\-]\s*(\d{1,2})/);
  if (numeric) {
    const year = Number(numeric[1]);
    const month = Number(numeric[2]);
    if (year >= 1950 && year <= 2100 && month >= 1 && month <= 12) {
      return { year, month };
    }
    return null;
  }

  const english = value.match(/^([A-Za-z]+)\.?\s+(\d{4})$/);
  if (english) {
    const month = monthMap[english[1].slice(0, 3).toLowerCase()];
    const year = Number(english[2]);
    if (month && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  const yearOnly = value.match(/^(\d{4})$/);
  if (yearOnly) {
    const year = Number(yearOnly[1]);
    if (year >= 1950 && year <= 2100) {
      return { year, month: 1 };
    }
  }

  return null;
}

function isPresentToken(token: string) {
  return /^(?:至今|现在|目前|present|current|now)$/i.test(token.trim());
}

export function extractDateRanges(text: string): ParsedDateRange[] {
  const ranges: ParsedDateRange[] = [];
  const pattern = new RegExp(RANGE_SOURCE, "gi");
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const start = parseDatePoint(match[1]);
    const endToken = match[2].trim();
    const isCurrent = isPresentToken(endToken);
    const end = isCurrent ? null : parseDatePoint(endToken);

    if (start && (isCurrent || end)) {
      ranges.push({
        raw: match[0].replace(/\s+/g, " ").trim(),
        start,
        end,
        isCurrent,
      });
    }

    if (match[0].length === 0) pattern.lastIndex += 1;
  }

  return ranges;
}

export function extractFirstDateRange(text: string): ParsedDateRange | null {
  return extractDateRanges(text)[0] ?? null;
}

export function stripDateRanges(text: string): string {
  return text
    .replace(new RegExp(RANGE_SOURCE, "gi"), " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatYearMonth(point: ParsedDatePoint) {
  return `${point.year}.${String(point.month).padStart(2, "0")}`;
}

function toMonthIndex(point: ParsedDatePoint) {
  return point.year * 12 + (point.month - 1);
}

export function summarizeWorkTimeline(
  ranges: ParsedDateRange[],
  referenceDate = new Date(),
): WorkTimelineSummary {
  const currentIndex =
    referenceDate.getFullYear() * 12 + referenceDate.getMonth();
  const intervals = ranges
    .map((range) => {
      const start = toMonthIndex(range.start);
      const end = range.isCurrent
        ? currentIndex
        : range.end
          ? toMonthIndex(range.end)
          : Number.NaN;
      return { start, end, range };
    })
    .filter(
      (item) =>
        Number.isFinite(item.start) &&
        Number.isFinite(item.end) &&
        item.end >= item.start,
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);

  if (intervals.length === 0) {
    return {
      totalMonths: 0,
      years: 0,
      validRangeCount: 0,
      overlaps: [],
      gaps: [],
    };
  }

  const overlaps: Array<{ first: string; second: string }> = [];
  const gaps: Array<{ months: number; after: string; before: string }> = [];
  let totalMonths = 0;
  let mergedStart = intervals[0].start;
  let mergedEnd = intervals[0].end;

  for (let index = 1; index < intervals.length; index += 1) {
    const next = intervals[index];
    if (next.start <= mergedEnd) {
      if (next.start < mergedEnd) {
        overlaps.push({
          first: intervals[index - 1].range.raw,
          second: next.range.raw,
        });
      }
      mergedEnd = Math.max(mergedEnd, next.end);
      continue;
    }

    totalMonths += mergedEnd - mergedStart;
    const gapMonths = next.start - mergedEnd - 1;
    if (gapMonths >= 6) {
      gaps.push({
        months: gapMonths,
        after: formatYearMonth({
          year: Math.floor(mergedEnd / 12),
          month: (mergedEnd % 12) + 1,
        }),
        before: formatYearMonth(next.range.start),
      });
    }
    mergedStart = next.start;
    mergedEnd = next.end;
  }

  totalMonths += mergedEnd - mergedStart;

  return {
    totalMonths,
    years: Math.round((totalMonths / 12) * 10) / 10,
    validRangeCount: intervals.length,
    overlaps,
    gaps,
  };
}
