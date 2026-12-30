import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ArrowLeftIcon } from "@/components/icons";
import { FirstPartyEvent } from "@/components/analytics/first-party-event";
import { WorkbenchShell } from "@/components/workbench/shell";
import {
  ButtonLink,
  PageIntro,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/workbench/ui";
import { aiFeatureLabel } from "@/lib/ai/features";
import { getCurrentUser } from "@/lib/server/auth";
import {
  getCommercialAccount,
  getDailyBudgetLimits,
} from "@/lib/server/commercial";

export const metadata: Metadata = {
  title: "套餐与额度",
};

const transactionLabels: Record<string, string> = {
  grant: "套餐发放",
  reserve: "AI 调用预占",
  settle: "AI 调用结算",
  release: "失败返还",
  expire: "过期",
  refund: "退款",
  adjust: "人工调整",
};

function formatDateTime(value: string) {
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

export default async function AccountPlanPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const account = await getCommercialAccount(user.id, user.role);
  const workspaceHref =
    user.role === "recruiter" ? "/recruiters" : "/job-seekers";
  const limits = getDailyBudgetLimits();
  const isDesktop = process.env.DESKTOP_MODE === "true";

  return (
    <WorkbenchShell role={user.role} user={user}>
      <FirstPartyEvent eventName="plan_viewed" />
      <PageIntro
        eyebrow="套餐与额度"
        title="看清每次 AI 使用需要多少点数"
        description={
          isDesktop
            ? "桌面本机模式：AI 调用费用由你自己的 DeepSeek 账户承担，不消耗内测点数；这里仍展示兼容的套餐、流水与成本保护。"
            : "AI 调用成功保存后按功能扣除点数；上游失败、输出校验失败、取消或未保存结果时不扣点数。内部重试仍只结算一次。"
        }
        actions={
          <ButtonLink
            href="/account"
            variant="secondary"
            icon={<ArrowLeftIcon className="h-4 w-4" />}
          >
            返回账号与资料
          </ButtonLink>
        }
      />

      {isDesktop ? (
        <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs leading-6 text-blue-900">
          桌面本机模式：请在“账号与资料”配置你自己的 DeepSeek API Key。调用费用由你的 DeepSeek 账户承担，
          本地不收取点数；系统仍记录 Token 与估算成本用于预算保护和用量统计。
        </div>
      ) : null}

      {!isDesktop && account.balance < 5 ? (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900">
          当前可用点数较低（{account.balance} 点）。部分功能需要 4 点，建议在继续使用 AI
          前联系运营人员补充额度。本站当前不提供假装成功的在线支付入口。
        </div>
      ) : null}

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="p-5 lg:col-span-2">
          <PanelHeader
            title="当前套餐"
            description={account.plan.description ?? "套餐配置说明待补充。"}
            action={<StatusBadge tone="blue">{account.plan.name}</StatusBadge>}
          />
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 px-4 py-4">
              <p className="text-xs text-slate-500">可用 AI 点数</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-navy-950">
                {account.balance}
                <span className="ml-1 text-xs font-medium text-slate-500">点</span>
              </p>
              <p className="mt-2 text-[11px] text-slate-500">
                当前余额不含正在处理中的预占点数
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-4 py-4">
              <p className="text-xs text-slate-500">套餐每月赠送</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-navy-950">
                {account.plan.monthlyPoints}
                <span className="ml-1 text-xs font-medium text-slate-500">点</span>
              </p>
              <p className="mt-2 text-[11px] text-slate-500">
                自然月按北京时间重置，未使用部分是否结转以运营规则为准
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-4 py-4">
              <p className="text-xs text-slate-500">7 天内到期</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-navy-950">
                {account.expiringSoonPoints}
                <span className="ml-1 text-xs font-medium text-slate-500">点</span>
              </p>
              <p className="mt-2 text-[11px] text-slate-500">
                有效点数批次 {account.activeLots} 个
              </p>
            </div>
          </div>
          <p className="mt-4 text-[11px] leading-5 text-slate-500">
            当前套餐：{account.plan.name}
            {account.plan.priceCents > 0
              ? ` · ${(account.plan.priceCents / 100).toFixed(2)} 元`
              : " · 内测阶段不收费"}
            {account.billingMode === "off"
              ? " · 商业化扣费当前关闭"
              : account.billingMode === "shadow"
                ? " · 正在灰度观察，不扣真实点数"
                : " · 已启用点数扣减"}
          </p>
        </Panel>

        <Panel className="p-5">
          <PanelHeader title="如何获得更多额度" />
          <div className="mt-4 space-y-3 text-sm leading-6 text-slate-600">
            <p>
              正式收费前，运营人员可以通过后台为邀请制内测账号发放体验点数和付费点数。
              所有发放、调整与退款都会留下流水和操作记录。
            </p>
            <p>
              在线支付尚未接入；在没有真实商户和支付渠道前，我们不会展示虚假的支付成功页面。
            </p>
            <Link
              href="/account/usage"
              className="inline-flex text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              查看 AI 用量与费用 →
            </Link>
            <div className="rounded-2xl bg-slate-50 px-3 py-3 text-[11px] leading-5 text-slate-500">
              成本保护：每个账号每日估算成本上限约 ¥{limits.userCny}，平台每日总估算成本上限约
              ¥{limits.globalCny}。达到上限时新调用会被阻止；这只是估算保护，不等同于平台最终账单。
            </div>
          </div>
        </Panel>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel className="p-5">
          <PanelHeader
            title="功能点数说明"
            description="点数由运营配置；失败不扣用户点数。"
          />
          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 font-medium">AI 功能</th>
                  <th className="px-3 py-2.5 text-right font-medium">点数</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {account.featurePrices.map((item) => (
                  <tr key={item.featureCode}>
                    <td className="px-3 py-2.5 text-slate-700">
                      {aiFeatureLabel(item.featureCode)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-navy-950">
                      {item.points} 点
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            模拟面试逐题反馈按题计算点数；一次面试的出题、5 题反馈和总结会分别结算。
          </p>
        </Panel>

        <Panel className="p-5">
          <PanelHeader
            title="最近点数流水"
            description="展示最近 30 条，不展示其他账号的数据。"
          />
          <div className="mt-4 max-h-[360px] overflow-y-auto rounded-2xl border border-slate-200">
            {account.recentTransactions.length === 0 ? (
              <p className="px-4 py-10 text-center text-xs text-slate-500">
                暂无点数流水。
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 bg-white">
                {account.recentTransactions.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-3 px-3 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-700">
                        {transactionLabels[item.type] ?? item.type}
                        {item.featureCode
                          ? ` · ${aiFeatureLabel(item.featureCode)}`
                          : ""}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {formatDateTime(item.createdAt)}
                        {item.note ? ` · ${item.note}` : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-semibold ${
                        item.pointsDelta > 0
                          ? "text-emerald-700"
                          : item.pointsDelta < 0
                            ? "text-slate-700"
                            : "text-slate-500"
                      }`}
                    >
                      {item.pointsDelta > 0 ? "+" : ""}
                      {item.pointsDelta} 点
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <ButtonLink href={workspaceHref} variant="secondary">
          返回工作台
        </ButtonLink>
        <Link
          href="/legal/terms"
          className="inline-flex items-center text-xs font-semibold text-blue-700 hover:text-blue-800"
        >
          查看用户协议与计费说明 →
        </Link>
      </div>
    </WorkbenchShell>
  );
}
