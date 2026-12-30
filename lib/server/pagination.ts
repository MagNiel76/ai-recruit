if (typeof window !== "undefined") {
  throw new Error("分页参数工具不能在浏览器中运行。");
}

export function readLimitOffset(
  request: Request,
  defaults: { limit: number; maxLimit?: number },
) {
  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit");
  const rawOffset = params.get("offset");
  const parsedLimit = rawLimit === null ? defaults.limit : Number(rawLimit);
  const parsedOffset = rawOffset === null ? 0 : Number(rawOffset);
  const maxLimit = defaults.maxLimit ?? 50;
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(maxLimit, Math.max(1, Math.trunc(parsedLimit)))
    : defaults.limit;
  const offset = Number.isFinite(parsedOffset)
    ? Math.min(100_000, Math.max(0, Math.trunc(parsedOffset)))
    : 0;
  return { limit, offset };
}
