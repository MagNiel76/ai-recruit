"use client";

import { useState } from "react";

import type { PriceVersionRow } from "@/lib/server/ai-price-store";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

export function OpsPricingPanel({
  initialVersions,
  canWrite,
}: {
  initialVersions: PriceVersionRow[];
  canWrite: boolean;
}) {
  const [versions, setVersions] = useState(initialVersions);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function activate(version: string) {
    if (!canWrite || busy) return;
    if (!window.confirm(`确认启用价格版本 ${version}？新调用将使用该版本估算成本。`)) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/ops/pricing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setError(payload?.error?.message ?? "价格版本启用失败。");
        return;
      }
      setVersions(payload.data);
      setMessage(`已启用价格版本 ${version}。`);
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-navy-950">
            AI 成本价格版本
          </h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            每次 AI 调用使用当时启用的版本估算成本并写入用量事件。
            新版本应先由 API 创建并核对官方价格，再在此启用。
          </p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-800">
          {versions.length} 个版本
        </span>
      </div>
      {error ? <p role="alert" className="mt-3 text-xs font-medium text-rose-700">{error}</p> : null}
      {message ? <p role="status" className="mt-3 text-xs font-medium text-emerald-700">{message}</p> : null}
      <ul className="mt-4 space-y-2">
        {versions.map((version) => (
          <li
            key={version.version}
            className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 px-4 py-3 text-xs"
          >
            <div className="min-w-0">
              <p className="font-semibold text-slate-700">
                {version.version}{" "}
                {version.active ? (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                    当前启用
                  </span>
                ) : null}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                生效 {formatDate(version.effectiveAt)}
                {version.notes ? ` · ${version.notes}` : ""}
              </p>
              {version.sourceUrl ? (
                <p className="mt-0.5 break-all text-[11px] text-slate-500">
                  {version.sourceUrl}
                </p>
              ) : null}
            </div>
            {!version.active && canWrite ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void activate(version.version)}
                className="rounded-lg border border-blue-200 px-3 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
              >
                启用此版本
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
