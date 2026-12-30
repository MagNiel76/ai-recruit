if (typeof window !== "undefined") {
  throw new Error("AI 限额上下文不能在浏览器中运行。");
}

import { AsyncLocalStorage } from "node:async_hooks";

type AiLimitContext = {
  maxOutputTokens: number | null;
};

const limitStorage = new AsyncLocalStorage<AiLimitContext>();

export function runWithAiOutputLimit<T>(
  maxOutputTokens: number | null | undefined,
  callback: () => Promise<T>,
): Promise<T> {
  return limitStorage.run(
    { maxOutputTokens: maxOutputTokens ?? null },
    callback,
  );
}

export function getAiOutputLimit() {
  return limitStorage.getStore()?.maxOutputTokens ?? null;
}
