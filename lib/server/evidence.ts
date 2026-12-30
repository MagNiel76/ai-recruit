if (typeof window !== "undefined") {
  throw new Error(
    "证据校验服务端模块不能在浏览器中运行。",
  );
}

export function normalizeForEvidence(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[•●▪▫■□◆◇]/g, "")
    .replace(/[\s\u200b-\u200d\u2060\ufeff]+/g, "")
    .toLocaleLowerCase("zh-CN");
}

export function evidenceExistsInSource(
  quote: string,
  normalizedSource: string,
) {
  const normalizedQuote = normalizeForEvidence(quote);
  return (
    normalizedQuote.length > 0 &&
    normalizedSource.includes(normalizedQuote)
  );
}
