if (typeof window !== "undefined") {
  throw new Error("AI JSON 解析模块不能在浏览器中运行。");
}

/**
 * 从模型输出中提取第一个完整、可解析的 JSON 值。
 *
 * 仅处理“前后说明文字/Markdown 围栏/零宽字符”这类格式噪声，不修复
 * 缺失字段、不补全截断内容、不改变核心业务校验。
 */
export function parseModelJson(content: string): unknown | undefined {
  const cleaned = content
    .replace(/^\uFEFF/, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
  if (!cleaned) return undefined;

  const candidates = [cleaned];
  for (const match of cleaned.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    if (match[1]?.trim()) candidates.push(match[1].trim());
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // 继续尝试提取 balanced JSON。
    }
    for (let start = 0; start < candidate.length; start += 1) {
      const first = candidate[start];
      if (first !== "{" && first !== "[") continue;
      const output = extractBalanced(candidate, start);
      if (!output) continue;
      try {
        return JSON.parse(output);
      } catch {
        // 继续查找后续 JSON 对象。
      }
    }
  }
  return undefined;
}

function extractBalanced(input: string, start: number) {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let index = start; index < input.length; index += 1) {
    const character = input[index];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }
    if (character === '"') {
      inString = true;
      continue;
    }
    if (character === "{" || character === "[") {
      stack.push(character);
      continue;
    }
    if (character === "}" || character === "]") {
      const expected = character === "}" ? "{" : "[";
      if (stack[stack.length - 1] !== expected) return null;
      stack.pop();
      if (stack.length === 0) {
        return input.slice(start, index + 1);
      }
    }
  }
  return null;
}
