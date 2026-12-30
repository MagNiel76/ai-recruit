import {
  AI_ATTEMPT_STATUS_META,
  AI_FEATURE_KEYS,
  AI_FEATURE_META,
  DEEPSEEK_PRICING_SOURCE_URL,
  aiFeatureLabel,
} from "@/lib/ai/features";
import type { AiUsageSummary } from "@/lib/server/ai-usage-data";
import {
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";

function formatCny(value: number) {
  return `¥${value.toFixed(value === 0 ? 2 : 4)}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

export function AiUsageDashboard({
  summary,
}: {
  summary: AiUsageSummary;
}) {
  const { totals, byFeature, recentEvents } = summary;
  const successRate =
    totals.calls > 0
      ? Math.round((totals.successfulCalls / totals.calls) * 100)
      : 0;
  const orderedFeatures = AI_FEATURE_KEYS.map((feature) => ({
    feature,
    row: byFeature.find((item) => item.feature === feature) ?? null,
  })).filter((item) => item.row !== null);

  if (totals.calls === 0) {
    return (
      <Panel className="mt-6 flex flex-col items-center justify-center px-5 py-14 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
          <span className="text-lg font-semibold">AI</span>
        </span>
        <p className="mt-4 text-base font-semibold text-navy-950">
          最近 {summary.days} 天还没有 AI 调用记录
        </p>
        <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500">
          使用求职者 AI 诊断、岗位匹配、简历优化、模拟面试，或招聘方简历深析、JD
          分析与人岗匹配后，这里会显示调用次数、Token 消耗、估算费用与失败情况。
        </p>
      </Panel>
    );
  }

  return (
    <div className="mt-6 space-y-5">
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <Panel className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 sm:text-sm">AI 调用次数</p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-navy-950 sm:text-[2rem]">
            {totals.calls}
            <span className="ml-1.5 text-xs font-medium text-slate-500">次功能调用</span>
          </p>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            共 {totals.attempts} 次上游尝试，成功 {totals.successfulCalls} 次
          </p>
        </Panel>
        <Panel className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 sm:text-sm">功能成功率</p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-navy-950 sm:text-[2rem]">
            {successRate}
            <span className="ml-1.5 text-xs font-medium text-slate-500">%</span>
          </p>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            失败尝试 {totals.failedAttempts} 次（含自动重试前失败）
          </p>
        </Panel>
        <Panel className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 sm:text-sm">Token 消耗</p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-navy-950 sm:text-[2rem]">
            {totals.totalTokens.toLocaleString("zh-CN")}
          </p>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            输入 {totals.promptTokens.toLocaleString("zh-CN")} · 输出{" "}
            {totals.completionTokens.toLocaleString("zh-CN")}
          </p>
        </Panel>
        <Panel className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 sm:text-sm">估算费用</p>
          <p className="mt-2 text-2xl font-semibold leading-none tracking-tight text-navy-950 sm:text-[2rem]">
            {formatCny(totals.estimatedCostCny)}
          </p>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            平均尝试耗时 {totals.avgDurationMs} 毫秒
          </p>
        </Panel>
      </div>

      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="按功能统计"
          description="同一功能下按请求合并重试，费用与 Token 按实际上游尝试累计"
          action={<StatusBadge tone="slate">{orderedFeatures.length} 类功能</StatusBadge>}
        />
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {orderedFeatures.map(({ feature, row }) => {
            if (!row) return null;
            const meta = AI_FEATURE_META[feature];
            const attemptFailureRate =
              row.attempts > 0
                ? Math.round((row.failedAttempts / row.attempts) * 100)
                : 0;
            return (
              <div
                key={feature}
                className="rounded-2xl border border-slate-100 bg-[#fbfdff] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-navy-950">{meta.label}</p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">
                      {meta.description}
                    </p>
                  </div>
                  <StatusBadge
                    tone={attemptFailureRate === 0 ? "emerald" : attemptFailureRate < 30 ? "amber" : "slate"}
                  >
                    尝试失败率 {attemptFailureRate}%
                  </StatusBadge>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] sm:grid-cols-4">
                  <div>
                    <dt className="text-slate-500">功能调用</dt>
                    <dd className="mt-0.5 font-semibold text-navy-950">{row.calls} 次</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">上游尝试</dt>
                    <dd className="mt-0.5 font-semibold text-navy-950">{row.attempts} 次</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Token</dt>
                    <dd className="mt-0.5 font-semibold text-navy-950">
                      {row.totalTokens.toLocaleString("zh-CN")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">估算费用</dt>
                    <dd className="mt-0.5 font-semibold text-navy-950">
                      {formatCny(row.estimatedCostCny)}
                    </dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="最近调用尝试"
          description={`最近 ${summary.days} 天的调用记录，包含自动重试的每次尝试`}
          action={<StatusBadge tone="slate">{recentEvents.length} 条</StatusBadge>}
        />
        <div className="mt-4 space-y-2.5">
          {recentEvents.map((event) => {
            const status = AI_ATTEMPT_STATUS_META[event.status] ?? AI_ATTEMPT_STATUS_META.error;
            return (
              <div
                key={event.id}
                className="rounded-2xl border border-slate-100 bg-[#fbfdff] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-navy-950">
                      {aiFeatureLabel(event.feature)}
                    </p>
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                    <span className="text-[10px] text-slate-500">
                      第 {event.attemptNo} 次尝试
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {formatDate(event.createdAt)}
                  </span>
                </div>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  <span>模型 {event.model}</span>
                  <span>
                    Token {event.totalTokens === null ? "未返回" : event.totalTokens.toLocaleString("zh-CN")}
                  </span>
                  <span>耗时 {event.durationMs} 毫秒</span>
                  <span>
                    估算费用 {event.estimatedCostCny === null ? "暂不可估算" : formatCny(event.estimatedCostCny)}
                  </span>
                  {event.errorCode ? (
                    <span>错误码 {event.errorCode}</span>
                  ) : null}
                </p>
              </div>
            );
          })}
        </div>
      </Panel>

      <div className="rounded-2xl border border-blue-100 bg-blue-50/50 px-4 py-3 text-[11px] leading-5 text-slate-500">
        费用为服务端按 DeepSeek 公开单价和北京时间高峰/空闲时段计算的估算值，不包含中国法定节假日日历与可能的缓存计费差异，实际扣费以
        DeepSeek 账单为准。价格来源：
        <a
          href={DEEPSEEK_PRICING_SOURCE_URL}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-blue-700 underline underline-offset-2"
        >
          DeepSeek 官方价格页
        </a>
        。
      </div>
    </div>
  );
}
