if (typeof window !== "undefined") {
  throw new Error("AI 价格版本模块不能在浏览器中运行。");
}

import {
  getDefaultPricingSnapshot,
  parseModelPriceTable,
  type DeepSeekPricingSnapshot,
} from "./ai-pricing";
import { query, withTransaction } from "./db";
import { ApiError } from "./http";

export type PriceVersionRow = {
  version: string;
  modelPrices: unknown;
  sourceUrl: string | null;
  notes: string | null;
  active: boolean;
  effectiveAt: string;
  createdAt: string;
};

export async function getActivePriceSnapshot(): Promise<DeepSeekPricingSnapshot> {
  try {
    const result = await query<{
      version: string;
      model_prices: unknown;
    }>(
      `SELECT version, model_prices
       FROM ai_price_versions
       WHERE active = true
       LIMIT 1`,
    );
    const row = result.rows[0];
    if (row) {
      const table = parseModelPriceTable(row.model_prices);
      if (table) return { version: row.version, table };
    }
  } catch {
    // 价格版本表不可用时退回经过校验的环境变量/内置价格，不阻断 AI 调用。
  }
  return getDefaultPricingSnapshot();
}

export async function listPriceVersions(): Promise<PriceVersionRow[]> {
  const result = await query<{
    version: string;
    model_prices: unknown;
    source_url: string | null;
    notes: string | null;
    active: boolean;
    effective_at: Date;
    created_at: Date;
  }>(
    `SELECT version, model_prices, source_url, notes, active,
            effective_at, created_at
     FROM ai_price_versions
     ORDER BY active DESC, created_at DESC`,
  );
  return result.rows.map((row) => ({
    version: row.version,
    modelPrices: row.model_prices,
    sourceUrl: row.source_url,
    notes: row.notes,
    active: row.active,
    effectiveAt: new Date(row.effective_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function createPriceVersion({
  version,
  modelPrices,
  sourceUrl,
  notes,
  activate,
  actorId,
}: {
  version: string;
  modelPrices: unknown;
  sourceUrl?: string | null;
  notes?: string | null;
  activate: boolean;
  actorId: string;
}) {
  const normalizedVersion = version.trim();
  if (!/^[a-zA-Z0-9._-]{3,80}$/.test(normalizedVersion)) {
    throw new ApiError(
      "INVALID_REQUEST",
      "价格版本号需为 3-80 位字母、数字、点、下划线或连字符。",
      400,
    );
  }
  const table = parseModelPriceTable(modelPrices);
  if (!table) {
    throw new ApiError(
      "INVALID_REQUEST",
      "价格表必须同时包含 deepseek-flash 与 deepseek-v4-pro，并含 cachedInput/uncachedInput/output 的 peak/offPeak 非负数值。",
      400,
    );
  }
  await withTransaction(async (client) => {
    if (activate) {
      await client.query("UPDATE ai_price_versions SET active = false WHERE active = true");
    }
    await client.query(
      `INSERT INTO ai_price_versions
         (version, model_prices, source_url, notes, active, effective_at, created_by)
       VALUES ($1, $2::jsonb, $3, $4, $5, now(), $6)`,
      [
        normalizedVersion,
        JSON.stringify(table),
        sourceUrl?.trim().slice(0, 500) || null,
        notes?.trim().slice(0, 1000) || null,
        activate,
        actorId,
      ],
    );
  });
}

export async function activatePriceVersion(version: string) {
  const normalizedVersion = version.trim();
  await withTransaction(async (client) => {
    const exists = await client.query(
      "SELECT 1 FROM ai_price_versions WHERE version = $1",
      [normalizedVersion],
    );
    if (!exists.rows[0]) {
      throw new ApiError("PRICE_VERSION_NOT_FOUND", "价格版本不存在。", 404);
    }
    await client.query("UPDATE ai_price_versions SET active = false WHERE active = true");
    await client.query(
      "UPDATE ai_price_versions SET active = true WHERE version = $1",
      [normalizedVersion],
    );
  });
}
