export default function LegalLoading() {
  return (
    <div
      className="mx-auto flex min-h-[60vh] max-w-4xl items-center justify-center px-5 py-16"
      role="status"
      aria-live="polite"
    >
      <p className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600">
        正在加载法律文本…
      </p>
    </div>
  );
}
