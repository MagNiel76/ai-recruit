import Link from "next/link";
import { ArrowRightIcon, CheckIcon } from "@/components/icons";
import {
  Panel,
  PanelHeader,
  ProgressBar,
  StatusBadge,
} from "@/components/workbench/ui";

export type WorkflowChecklistStep = {
  title: string;
  description: string;
  done: boolean;
  locked?: boolean;
  href?: string;
  actionLabel?: string;
};

export function WorkflowChecklist({
  title,
  description,
  steps,
}: {
  title: string;
  description: string;
  steps: WorkflowChecklistStep[];
}) {
  const completed = steps.filter((step) => step.done).length;
  const allDone = completed === steps.length;
  const nextIndex = steps.findIndex(
    (step) => !step.done && !step.locked && step.href,
  );
  const gridClass =
    steps.length >= 5
      ? "md:grid-cols-2 xl:grid-cols-5"
      : "md:grid-cols-2 xl:grid-cols-4";

  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeader
        title={title}
        description={description}
        action={
          <StatusBadge tone={allDone ? "emerald" : "blue"}>
            已完成 {completed} / {steps.length}
          </StatusBadge>
        }
      />
      <ProgressBar
        value={steps.length > 0 ? (completed / steps.length) * 100 : 0}
        tone={allDone ? "emerald" : "blue"}
        label={`${title}进度 ${completed} / ${steps.length}`}
        className="mt-4"
      />
      <ol className={`mt-4 grid gap-2.5 ${gridClass}`}>
        {steps.map((step, index) => {
          const isNext = index === nextIndex;
          return (
            <li
              key={step.title}
              aria-current={isNext ? "step" : undefined}
              className={`flex flex-col rounded-2xl border p-3.5 ${
                step.done
                  ? "border-emerald-100 bg-emerald-50/45"
                  : isNext
                    ? "border-blue-300 bg-blue-50/60 shadow-sm"
                    : "border-slate-100 bg-[#fbfdff]"
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
                    step.done
                      ? "bg-emerald-600 text-white"
                      : isNext
                        ? "bg-navy-950 text-white"
                        : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {step.done ? (
                    <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} />
                  ) : (
                    index + 1
                  )}
                </span>
                <h3 className="min-w-0 text-sm font-semibold text-navy-950">
                  {step.title}
                </h3>
              </div>
              <p className="mt-2 flex-1 text-[11px] leading-5 text-slate-500">
                {step.description}
              </p>
              <div className="mt-3 text-[11px] font-semibold">
                {step.done ? (
                  <span className="text-emerald-700">已完成</span>
                ) : step.locked ? (
                  <span className="text-slate-500">先完成上一步</span>
                ) : step.href ? (
                  <Link
                    href={step.href}
                    className="inline-flex items-center gap-1 rounded-md text-blue-700 transition-colors hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  >
                    {isNext ? "现在开始：" : ""}
                    {step.actionLabel ?? "继续"}
                    <ArrowRightIcon className="h-3 w-3" />
                  </Link>
                ) : (
                  <span className="text-slate-500">待开始</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {allDone ? (
        <p className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 px-4 py-3 text-xs leading-5 text-emerald-800">
          已完成的步骤可以随时从工作台继续回看或重新生成；每一步结果都保存到当前账号。
        </p>
      ) : null}
    </Panel>
  );
}
