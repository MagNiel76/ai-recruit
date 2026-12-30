import Link from "next/link";
import { Logo } from "@/components/logo";

const footerLinks = [
  { label: "首页", href: "/" },
  { label: "求职者入口", href: "/login?next=%2Fjob-seekers" },
  { label: "招聘方入口", href: "/login?next=%2Frecruiters" },
  { label: "产品优势", href: "/#advantages" },
  { label: "用户协议", href: "/legal/terms" },
  { label: "隐私政策", href: "/legal/privacy" },
  { label: "AI 数据处理授权", href: "/legal/ai-processing" },
];

const footerFocusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-950";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/10 bg-navy-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs">
            <Logo tone="light" />
            <p className="mt-4 text-balance text-sm leading-6 text-slate-400">
              用 AI 辅助求职与招聘决策，让每一次准备与判断都更清晰、更有依据。
            </p>
          </div>

          <nav
            aria-label="页脚导航"
            className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm sm:flex sm:flex-wrap sm:gap-x-8"
          >
            {footerLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`w-fit rounded-md text-slate-300 transition-colors duration-200 hover:text-white motion-reduce:transition-none ${footerFocusRing}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs leading-5 text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} AI Recruit. 保留所有权利。</p>
          <p>AI 求职与招聘辅助平台</p>
        </div>
      </div>
    </footer>
  );
}
