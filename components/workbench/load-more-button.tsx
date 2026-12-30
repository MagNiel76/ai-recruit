export function LoadMoreButton({
  hasMore,
  isLoading,
  onClick,
  label = "加载更多历史记录",
}: {
  hasMore: boolean;
  isLoading: boolean;
  onClick: () => void;
  label?: string;
}) {
  if (!hasMore) return null;
  return (
    <div className="mt-4 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        disabled={isLoading}
        className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {isLoading ? "正在加载…" : label}
      </button>
    </div>
  );
}
