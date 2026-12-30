"use client";

import { useState, type FormEvent } from "react";

import { Panel } from "@/components/workbench/ui";

const categories = [
  { value: "experience", label: "体验建议" },
  { value: "bug", label: "问题反馈" },
  { value: "feature", label: "功能需求" },
  { value: "privacy", label: "隐私与数据" },
  { value: "other", label: "其他" },
];

export function FeedbackForm({ pagePath }: { pagePath?: string }) {
  const [category, setCategory] = useState("experience");
  const [rating, setRating] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [contactConsent, setContactConsent] = useState(false);
  const [contactEmail, setContactEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting") return;
    setError(null);
    if (message.trim().length < 5) {
      setError("请至少写 5 个字符，方便我们理解你的问题。");
      return;
    }
    if (contactConsent && contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setError("联系邮箱格式不正确。");
      return;
    }
    setStatus("submitting");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          rating,
          message: message.trim(),
          pagePath: pagePath || window.location.pathname,
          contactConsent,
          contactEmail: contactConsent ? contactEmail.trim() : undefined,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setError(payload?.error?.message ?? "提交失败，请稍后重试。");
        setStatus("idle");
        return;
      }
      setStatus("success");
      setMessage("");
      setRating(null);
      setContactEmail("");
      setContactConsent(false);
    } catch {
      setError("无法连接服务，请稍后重试。");
      setStatus("idle");
    }
  }

  return (
    <Panel className="mt-6 p-5 sm:p-7">
      {status === "success" ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm leading-7 text-emerald-900">
          感谢反馈，我们已经收到。你可以在运营处理后继续体验；如需联系，请确认已留下可用的邮箱并同意联系。
          <button
            type="button"
            onClick={() => setStatus("idle")}
            className="ml-2 font-semibold underline underline-offset-2"
          >
            再提交一条
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-600">
              反馈类型
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-700 outline-none focus:border-blue-400"
              >
                {categories.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="text-xs font-semibold text-slate-600">
              整体体验评分（可选）
              <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="体验评分">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(rating === value ? null : value)}
                    aria-pressed={rating === value}
                    className={`h-10 w-10 rounded-xl border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      rating === value
                        ? "border-blue-300 bg-blue-50 text-blue-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="block text-xs font-semibold text-slate-600">
            具体内容
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={6}
              maxLength={2000}
              placeholder="请描述遇到的问题、发生步骤或你希望改进的地方。请勿粘贴真实简历、身份证、联系方式等不必要的敏感信息。"
              className="mt-1.5 block w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm font-normal leading-7 text-slate-700 outline-none focus:border-blue-400"
            />
          </label>
          <p className="-mt-2 text-right text-[11px] text-slate-500">
            {message.length}/2000
          </p>

          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <label className="flex items-start gap-2.5 text-xs leading-6 text-slate-600">
              <input
                type="checkbox"
                checked={contactConsent}
                onChange={(event) => setContactConsent(event.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300"
              />
              <span>
                我同意运营人员在我留下的邮箱范围内联系我，了解这条反馈。
                不勾选时，反馈仍会匿名/假名化处理，不会保存我填写的联系邮箱。
              </span>
            </label>
            {contactConsent ? (
              <input
                type="email"
                value={contactEmail}
                onChange={(event) => setContactEmail(event.target.value)}
                maxLength={320}
                placeholder="联系邮箱（可选）"
                className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-400"
              />
            ) : null}
          </div>

          {error ? (
            <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-6 text-rose-800">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={status === "submitting"}
            className="inline-flex rounded-xl bg-navy-950 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-900 disabled:cursor-wait disabled:opacity-60"
          >
            {status === "submitting" ? "提交中…" : "提交反馈"}
          </button>
        </form>
      )}
    </Panel>
  );
}
