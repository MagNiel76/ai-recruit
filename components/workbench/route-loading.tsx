export function RouteLoading({ label = "正在加载工作台…" }: { label?: string }) {
  return (
    <div
      className="flex min-h-[40vh] items-center justify-center px-4 py-10"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 shadow-sm">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-blue-700"
        />
        {label}
      </div>
    </div>
  );
}
