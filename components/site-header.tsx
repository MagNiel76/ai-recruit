"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRightIcon,
  CloseIcon,
  MenuIcon,
} from "@/components/icons";
import { Logo } from "@/components/logo";
import type { AuthUser } from "@/lib/auth/types";

const publicNavigation = [
  { label: "首页", href: "/" },
  { label: "求职者入口", href: "/login?next=%2Fjob-seekers" },
  { label: "招聘方入口", href: "/login?next=%2Frecruiters" },
  { label: "登录 / 注册", href: "/login" },
];

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

export function SiteHeader({ user = null }: { user?: AuthUser | null }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const workspaceHref =
    user?.role === "recruiter" ? "/recruiters" : "/job-seekers";
  const navigation = user
    ? [
        { label: "首页", href: "/" },
        { label: "进入工作台", href: workspaceHref },
        { label: "账号与资料", href: "/account" },
      ]
    : publicNavigation;
  const isCurrent = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  useEffect(() => {
    if (!menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
        <Link
          href="/"
          aria-label="AI Recruit 首页"
          className={`rounded-xl ${focusRing}`}
          onClick={() => setMenuOpen(false)}
        >
          <Logo showBadge />
        </Link>

        <nav aria-label="主导航" className="hidden items-center gap-1 md:flex">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent(item.href) ? "page" : undefined}
              className={`inline-flex items-center rounded-full px-4 py-2 text-sm font-medium transition-colors duration-200 motion-reduce:transition-none ${focusRing} ${
                isCurrent(item.href)
                  ? "bg-slate-100 text-navy-950"
                  : "text-slate-600 hover:bg-slate-100 hover:text-navy-950"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          aria-label={menuOpen ? "关闭导航菜单" : "打开导航菜单"}
          onClick={() => setMenuOpen((open) => !open)}
          className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-navy-950 transition-colors duration-200 hover:bg-slate-50 motion-reduce:transition-none md:hidden ${focusRing}`}
        >
          {menuOpen ? (
            <CloseIcon className="h-5 w-5" />
          ) : (
            <MenuIcon className="h-5 w-5" />
          )}
        </button>
      </div>

      {menuOpen ? (
        <div
          id="mobile-navigation"
          className="border-t border-slate-200/70 bg-white/95 px-5 pb-4 pt-3 md:hidden"
        >
          <nav aria-label="移动端导航" className="flex flex-col gap-1">
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isCurrent(item.href) ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
                className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-colors duration-200 motion-reduce:transition-none ${focusRing} ${
                  isCurrent(item.href)
                    ? "bg-slate-100 text-navy-950"
                    : "text-slate-700 hover:bg-slate-100 hover:text-navy-950"
                }`}
              >
                {item.label}
                <ArrowRightIcon className="h-4 w-4 text-slate-500" />
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
