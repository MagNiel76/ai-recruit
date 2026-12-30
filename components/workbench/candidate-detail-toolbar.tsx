"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileTextIcon, StarIcon } from "@/components/icons";
import {
  CANDIDATE_STAGE_OPTIONS,
  type CandidateStage,
} from "@/lib/recruiters/types";

export function CandidateDetailToolbar({
  candidateId,
  resumeId,
  initialFavorite,
  initialStage,
}: {
  candidateId: string;
  resumeId: string;
  initialFavorite: boolean;
  initialStage: CandidateStage;
}) {
  const router = useRouter();
  const [isFavorite, setIsFavorite] = useState(initialFavorite);
  const [stage, setStage] = useState<CandidateStage>(initialStage);
  const [pendingAction, setPendingAction] = useState<
    "favorite" | "stage" | "delete" | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  async function patchCandidate(
    body: { isFavorite?: boolean; stage?: CandidateStage },
    action: "favorite" | "stage",
  ) {
    if (pendingAction) return false;
    setPendingAction(action);
    setError(null);
    try {
      const response = await fetch(
        `/api/recruiters/candidates/${candidateId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      let payload: { ok?: boolean; error?: { message?: string } } | null = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error?.message || "候选人更新失败，请稍后重试。");
      }
      router.refresh();
      return true;
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "候选人更新失败，请稍后重试。",
      );
      return false;
    } finally {
      setPendingAction(null);
    }
  }

  async function handleFavorite() {
    const next = !isFavorite;
    const success = await patchCandidate({ isFavorite: next }, "favorite");
    if (success) setIsFavorite(next);
  }

  async function handleStage(value: CandidateStage) {
    const previous = stage;
    setStage(value);
    const success = await patchCandidate({ stage: value }, "stage");
    if (!success) setStage(previous);
  }

  async function handleDelete() {
    if (pendingAction) return;
    if (
      !window.confirm(
        "确定要删除该候选人吗？他的简历原文、AI 分析结果和所有匹配记录也会一并删除，且无法恢复。",
      )
    ) {
      return;
    }
    setPendingAction("delete");
    setError(null);
    try {
      const response = await fetch(
        `/api/recruiters/candidates/${candidateId}`,
        { method: "DELETE" },
      );
      let payload: { ok?: boolean; error?: { message?: string } } | null = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error?.message || "候选人删除失败，请稍后重试。");
      }
      router.push("/recruiters/candidates");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "候选人删除失败，请稍后重试。",
      );
      setPendingAction(null);
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={isFavorite}
          disabled={pendingAction !== null}
          onClick={() => void handleFavorite()}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-wait disabled:opacity-60 ${
            isFavorite
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-white text-slate-600 hover:border-amber-200 hover:bg-amber-50/60"
          }`}
        >
          <StarIcon
            className="h-4 w-4"
            fill={isFavorite ? "currentColor" : "none"}
          />
          {pendingAction === "favorite"
            ? "保存中…"
            : isFavorite
              ? "已收藏"
              : "收藏候选人"}
        </button>
        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-slate-500 sm:flex-none">
          <span className="shrink-0 font-medium">阶段</span>
          <select
            value={stage}
            disabled={pendingAction !== null}
            onChange={(event) =>
              void handleStage(event.target.value as CandidateStage)
            }
            className="min-w-[8.5rem] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-navy-950 outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100 disabled:cursor-wait disabled:opacity-60"
          >
            {CANDIDATE_STAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
        >
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <a
          href={`/api/recruiters/resumes/${resumeId}/file`}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/60 hover:text-navy-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <FileTextIcon className="h-3.5 w-3.5 text-blue-600" />
          下载原始简历
        </a>
        <button
          type="button"
          disabled={pendingAction !== null}
          onClick={() => void handleDelete()}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-wait disabled:opacity-60"
        >
          {pendingAction === "delete" ? "正在删除…" : "删除候选人及简历"}
        </button>
      </div>
    </div>
  );
}
