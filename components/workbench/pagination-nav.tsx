import Link from "next/link";

export function PaginationNav({
  basePath,
  page,
  pageSize,
  total,
  label = "列表分页",
}: {
  basePath: string;
  page: number;
  pageSize: number;
  total: number;
  label?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;
  const safePage = Math.min(totalPages, Math.max(1, page));
  const linkClass =
    "rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
  return (
    <nav
      aria-label={label}
      className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3"
    >
      <p className="text-xs text-slate-500">
        第 {safePage} / {totalPages} 页 · 共 {total} 条
      </p>
      <div className="flex items-center gap-2">
        {safePage > 1 ? (
          <Link href={`${basePath}?page=${safePage - 1}`} className={linkClass}>
            上一页
          </Link>
        ) : null}
        {safePage < totalPages ? (
          <Link href={`${basePath}?page=${safePage + 1}`} className={linkClass}>
            下一页
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
