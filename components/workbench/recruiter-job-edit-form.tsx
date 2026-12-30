"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { JD_MAX_DESCRIPTION_CHARS } from "@/lib/jd/types";
import type { RecruiterJobSummary } from "@/lib/recruiters/types";
import { Panel, PanelHeader, StatusBadge } from "@/components/workbench/ui";

function fieldClass() {
  return "mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100";
}

export function RecruiterJobEditForm({ job }: { job: RecruiterJobSummary }) {
  const router = useRouter();
  const [title, setTitle] = useState(job.title);
  const [company, setCompany] = useState(job.company);
  const [department, setDepartment] = useState(job.department ?? "");
  const [location, setLocation] = useState(job.location ?? "");
  const [employmentType, setEmploymentType] = useState(job.employmentType ?? "");
  const [salaryRange, setSalaryRange] = useState(job.salaryRange ?? "");
  const [openings, setOpenings] = useState(String(job.openings));
  const [rawDescription, setRawDescription] = useState(job.rawDescription);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setError(null);
    setMessage(null);
    setIsSaving(true);
    try {
      const response = await fetch(`/api/recruiters/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          title,
          company,
          department,
          location,
          employmentType,
          salaryRange,
          openings: Number(openings),
          rawDescription,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: RecruiterJobSummary }
        | { ok: false; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(
          payload && !payload.ok
            ? payload.error?.message || "岗位保存失败，请稍后重试。"
            : "岗位保存失败，请稍后重试。",
        );
        return;
      }
      setMessage(
        "岗位信息已更新，并生成新的 JD 分析版本。旧分析版本和旧匹配记录均已保留。",
      );
      router.refresh();
    } catch {
      setError("无法连接服务，请稍后重试。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Panel className="mt-6 p-5 sm:p-7">
      <PanelHeader
        title="编辑岗位与 JD"
        description="保存时由 DeepSeek 分析新的 JD，并插入一条新的 JD 分析历史；旧分析版本和旧匹配记录不修改，评分规则不变。"
        action={<StatusBadge tone="amber">重新分析将扣点</StatusBadge>}
      />
      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">岗位名称</span>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={fieldClass()} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">公司 / 团队</span>
            <input required value={company} onChange={(e) => setCompany(e.target.value)} maxLength={120} className={fieldClass()} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">部门（选填）</span>
            <input value={department} onChange={(e) => setDepartment(e.target.value)} maxLength={80} className={fieldClass()} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">城市（选填）</span>
            <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} className={fieldClass()} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">用工类型（选填）</span>
            <input value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} maxLength={40} className={fieldClass()} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">薪资范围（选填）</span>
            <input value={salaryRange} onChange={(e) => setSalaryRange(e.target.value)} maxLength={80} className={fieldClass()} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">招聘人数</span>
            <input required type="number" min={1} max={100} value={openings} onChange={(e) => setOpenings(e.target.value)} className={fieldClass()} />
          </label>
        </div>
        <label className="block">
          <span className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
            <span>岗位描述 JD</span>
            <span className="font-normal text-slate-500">
              {rawDescription.trim().length}/{JD_MAX_DESCRIPTION_CHARS} 字符
            </span>
          </span>
          <textarea
            required
            value={rawDescription}
            onChange={(e) => setRawDescription(e.target.value)}
            rows={14}
            maxLength={JD_MAX_DESCRIPTION_CHARS}
            className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-7 text-navy-950 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
        </label>

        {error ? (
          <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-6 text-rose-800">
            {error}
          </p>
        ) : null}
        {message ? (
          <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-6 text-emerald-900">
            {message}
            <Link href="/recruiters/jobs" className="ml-2 font-semibold underline underline-offset-2">
              返回岗位管理
            </Link>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-xl bg-navy-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            {isSaving ? "正在重新分析…" : "保存并重新分析 JD"}
          </button>
          <Link
            href="/recruiters/jobs"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            取消并返回
          </Link>
          <span className="text-[11px] text-slate-500">
            重新分析按「JD 重新分析」结算点数；输出不合格时不会保存新版本、不扣用户点数。
          </span>
        </div>
      </form>
    </Panel>
  );
}
