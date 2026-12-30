import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { ArrowRightIcon, SparklesIcon } from "@/components/icons";

export type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

export type BadgeTone =
  | "blue"
  | "cyan"
  | "emerald"
  | "amber"
  | "slate"
  | "navy";

export type AvatarTone = "blue" | "cyan" | "indigo" | "navy" | "emerald";

export type StatTone = "blue" | "cyan" | "navy" | "emerald" | "amber";

export type ProgressTone = "blue" | "cyan" | "navy" | "emerald" | "amber";

const badgeToneClasses: Record<BadgeTone, string> = {
  blue: "bg-blue-50 text-blue-700 ring-blue-100",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-100",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
  navy: "bg-navy-950 text-white ring-navy-950",
};

const avatarToneClasses: Record<AvatarTone, string> = {
  blue: "from-blue-600 to-cyan-500",
  cyan: "from-cyan-500 to-blue-500",
  indigo: "from-indigo-500 to-blue-600",
  navy: "from-navy-900 to-blue-700",
  emerald: "from-emerald-500 to-teal-500",
};

const statToneClasses: Record<StatTone, string> = {
  blue: "bg-blue-50 text-blue-700 ring-blue-100",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-100",
  navy: "bg-navy-950 text-white ring-navy-900",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
};

const statDotClasses: Record<StatTone, string> = {
  blue: "bg-blue-500",
  cyan: "bg-cyan-500",
  navy: "bg-navy-900",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
};

const progressToneClasses: Record<ProgressTone, string> = {
  blue: "from-blue-700 to-cyan-400",
  cyan: "from-cyan-500 to-sky-400",
  navy: "from-navy-900 to-blue-600",
  emerald: "from-emerald-500 to-teal-400",
  amber: "from-amber-500 to-orange-400",
};

const progressRingColors: Record<ProgressTone, string> = {
  blue: "#2563eb",
  cyan: "#06b6d4",
  navy: "#0a2142",
  emerald: "#10b981",
  amber: "#f59e0b",
};

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function PageIntro({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
          {eyebrow}
        </p>
        <h1 className="mt-2 text-2xl font-semibold leading-tight tracking-[-0.03em] text-navy-950 sm:text-[1.85rem]">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-slate-500 sm:text-[15px]">
          {description}
        </p>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:justify-end">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  icon,
  className,
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
  icon?: ReactNode;
  className?: string;
}) {
  const variantClasses =
    variant === "primary"
      ? "bg-navy-950 text-white shadow-lg shadow-navy-950/15 hover:bg-blue-900 hover:shadow-xl hover:shadow-blue-900/15"
      : "border border-slate-200 bg-white text-navy-950 shadow-sm hover:border-blue-200 hover:bg-blue-50/60";

  return (
    <Link
      href={href}
      className={cx(
        "group inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none",
        variantClasses,
        className,
      )}
    >
      {icon ? <span className="shrink-0">{icon}</span> : null}
      <span>{children}</span>
      {icon ? null : (
        <ArrowRightIcon className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
      )}
    </Link>
  );
}

export function TextLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "group inline-flex items-center gap-1 rounded-md text-sm font-medium text-blue-700 transition-colors hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2",
        className,
      )}
    >
      {children}
      <ArrowRightIcon className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </Link>
  );
}

export function Panel({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cx(
        "rounded-3xl border border-slate-200/80 bg-white shadow-[0_20px_60px_-45px_rgba(6,22,46,0.35)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight text-navy-950 sm:text-[17px]">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function StatusBadge({
  children,
  tone = "blue",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none ring-1",
        badgeToneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Avatar({
  initials,
  tone = "blue",
  size = "md",
  className,
}: {
  initials: string;
  tone?: AvatarTone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClasses = {
    sm: "h-8 w-8 rounded-lg text-[11px]",
    md: "h-10 w-10 rounded-xl text-sm",
    lg: "h-14 w-14 rounded-2xl text-lg",
  };

  return (
    <span
      aria-hidden="true"
      className={cx(
        "grid shrink-0 place-items-center bg-gradient-to-br font-semibold text-white shadow-sm",
        avatarToneClasses[tone],
        sizeClasses[size],
        className,
      )}
    >
      {initials}
    </span>
  );
}

export function ProgressBar({
  value,
  tone = "blue",
  className,
  label,
}: {
  value: number;
  tone?: ProgressTone;
  className?: string;
  label?: string;
}) {
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={cx(
        "h-2 w-full overflow-hidden rounded-full bg-slate-100",
        className,
      )}
    >
      <div
        className={cx(
          "h-full rounded-full bg-gradient-to-r",
          progressToneClasses[tone],
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function ProgressRing({
  value,
  tone = "blue",
  size = "md",
  className,
  suffix = "分",
}: {
  value: number;
  tone?: ProgressTone;
  size?: "sm" | "md" | "lg";
  className?: string;
  suffix?: string;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  const sizeClasses = {
    sm: "h-11 w-11 text-[10px]",
    md: "h-14 w-14 text-xs",
    lg: "h-20 w-20 text-base",
  };

  return (
    <span
      role="img"
      aria-label={`${clamped} ${suffix}`}
      className={cx(
        "relative inline-grid shrink-0 place-items-center",
        sizeClasses[size],
        className,
      )}
    >
      <svg
        viewBox="0 0 48 48"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full -rotate-90"
      >
        <circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          stroke="#e7eef8"
          strokeWidth="4.5"
        />
        <circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          stroke={progressRingColors[tone]}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference.toFixed(2)}
          strokeDashoffset={offset.toFixed(2)}
        />
      </svg>
      <span className="relative font-bold leading-none text-navy-950">
        {clamped}
        <span className="text-[0.65em] font-semibold">{suffix}</span>
      </span>
    </span>
  );
}

export function StatCard({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  tone = "blue",
  progress,
}: {
  label: string;
  value: string;
  unit?: string;
  hint: string;
  icon: IconComponent;
  tone?: StatTone;
  progress?: number;
}) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_20px_60px_-48px_rgba(6,22,46,0.4)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 sm:text-sm">
            {label}
          </p>
          <p className="mt-2 flex items-baseline gap-1.5 text-navy-950">
            <span className="text-2xl font-semibold leading-none tracking-tight sm:text-[2rem]">
              {value}
            </span>
            {unit ? (
              <span className="text-xs font-medium text-slate-500 sm:text-sm">
                {unit}
              </span>
            ) : null}
          </p>
        </div>
        <span
          className={cx(
            "grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1",
            statToneClasses[tone],
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
      </div>
      {typeof progress === "number" ? (
        <ProgressBar
          value={progress}
          label={`${label} ${progress}%`}
          className="mt-3"
        />
      ) : null}
      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-5 text-slate-500 sm:text-xs">
        <span
          aria-hidden="true"
          className={cx(
            "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
            statDotClasses[tone],
          )}
        />
        <span>{hint}</span>
      </p>
    </article>
  );
}

export function DemoNote({
  children = "请将页面中的 AI 分析作为辅助参考，并结合原始材料和人工判断复核。",
}: {
  children?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs leading-5 text-blue-900/75">
      <SparklesIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
      <p>{children}</p>
    </div>
  );
}
