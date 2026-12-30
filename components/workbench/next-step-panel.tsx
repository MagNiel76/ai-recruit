"use client";

import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { Panel } from "@/components/workbench/ui";
import {
  INTERVIEW_HANDOFF_STORAGE_KEY,
  type InterviewHandoff,
} from "@/lib/seeker/handoff";

export type NextStepLink = {
  href: string;
  title: string;
  description: string;
  actionLabel?: string;
  handoff?: InterviewHandoff;
};

export function NextStepPanel({
  title,
  description,
  links,
}: {
  title: string;
  description: string;
  links: NextStepLink[];
}) {
  if (links.length === 0) return null;

  return (
    <Panel className="mt-5 border-blue-100 bg-gradient-to-br from-[#f4f8ff] via-white to-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-700">
            下一步
          </p>
          <h2 className="mt-1.5 text-base font-semibold tracking-tight text-navy-950 sm:text-lg">
            {title}
          </h2>
          <p className="mt-1.5 max-w-3xl text-xs leading-6 text-slate-500">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {links.map((link) => (
          <Link
            key={`${link.href}-${link.title}`}
            href={link.href}
            onClick={() => {
              if (!link.handoff) return;
              try {
                window.sessionStorage.setItem(
                  INTERVIEW_HANDOFF_STORAGE_KEY,
                  JSON.stringify(link.handoff),
                );
              } catch {
                // 浏览器禁用存储时，仍通过 URL 带入岗位名称。
              }
            }}
            className="group flex items-start justify-between gap-3 rounded-2xl border border-blue-100/80 bg-white/85 p-4 transition-colors hover:border-blue-300 hover:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-navy-950 group-hover:text-blue-700">
                {link.title}
              </span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">
                {link.description}
              </span>
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700">
                {link.actionLabel ?? "继续"}
                <ArrowRightIcon className="h-3 w-3" />
              </span>
            </span>
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100 transition-transform group-hover:translate-x-0.5">
              <ArrowRightIcon className="h-4 w-4" />
            </span>
          </Link>
        ))}
      </div>
    </Panel>
  );
}
