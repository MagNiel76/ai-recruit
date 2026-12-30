import Link from "next/link";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center bg-[#f4f7fb] px-5 py-12"
    >
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
          404
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-navy-950">
          没有找到这个页面
        </h1>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          链接可能已经失效，或者你没有访问该页面的权限。请检查地址，或返回工作台继续。
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="rounded-xl bg-navy-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
          >
            返回首页
          </Link>
          <Link
            href="/login"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            去登录
          </Link>
        </div>
      </div>
    </main>
  );
}
