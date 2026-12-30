type LogoProps = {
  /** dark：用于白色背景；light：用于深色背景 */
  tone?: "dark" | "light";
  showBadge?: boolean;
  className?: string;
};

export function Logo({
  tone = "dark",
  showBadge = false,
  className = "",
}: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <span
        aria-hidden="true"
        className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[13px] bg-gradient-to-br from-blue-500 via-blue-600 to-cyan-400 shadow-lg shadow-blue-600/25"
      >
        <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden="true">
          <path
            d="M20 6C21.4 14.6 25.4 18.6 34 20C25.4 21.4 21.4 25.4 20 34C18.6 25.4 14.6 21.4 6 20C14.6 18.6 18.6 14.6 20 6Z"
            fill="#ffffff"
          />
          <circle cx="30.8" cy="9.2" r="1.9" fill="#a5f3fc" />
        </svg>
      </span>

      <span
        className={`text-[1.18rem] font-bold leading-none tracking-[-0.02em] ${
          tone === "light" ? "text-white" : "text-navy-950"
        }`}
      >
        AI Recruit
      </span>

      {showBadge ? (
        <span
          className={`hidden rounded-full px-2.5 py-1 text-[11px] font-medium tracking-wide sm:inline-flex ${
            tone === "light"
              ? "bg-white/10 text-blue-100"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          AI 招聘助手
        </span>
      ) : null}
    </span>
  );
}
