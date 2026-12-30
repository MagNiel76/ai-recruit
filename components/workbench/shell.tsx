"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BriefcaseIcon,
  ChartBarIcon,
  ChevronDownIcon,
  CloseIcon,
  FileSearchIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  MenuIcon,
  MicIcon,
  SparklesIcon,
  TargetIcon,
  UsersIcon,
} from "@/components/icons";
import { Logo } from "@/components/logo";
import {
  Avatar,
  type AvatarTone,
  type IconComponent,
} from "@/components/workbench/ui";
import type { AuthUser } from "@/lib/auth/types";

export type WorkbenchRole = "seeker" | "recruiter";

type NavItem = {
  label: string;
  href: string;
  icon: IconComponent;
};

const NAV_ITEMS: Record<WorkbenchRole, NavItem[]> = {
  seeker: [
    { label: "工作台", href: "/job-seekers", icon: LayoutDashboardIcon },
    { label: "我的简历", href: "/job-seekers/resume", icon: FileTextIcon },
    {
      label: "AI 简历诊断",
      href: "/job-seekers/resume-analysis",
      icon: FileSearchIcon,
    },
    { label: "智能岗位匹配", href: "/job-seekers/jobs", icon: TargetIcon },
    {
      label: "AI 简历优化",
      href: "/job-seekers/resume-optimizer",
      icon: SparklesIcon,
    },
    { label: "AI 面试模拟", href: "/job-seekers/interview", icon: MicIcon },
    { label: "账号与资料", href: "/account", icon: UsersIcon },
  ],
  recruiter: [
    { label: "工作台", href: "/recruiters", icon: LayoutDashboardIcon },
    { label: "岗位管理", href: "/recruiters/jobs", icon: BriefcaseIcon },
    {
      label: "导入简历",
      href: "/recruiters/resume-parser",
      icon: FileSearchIcon,
    },
    {
      label: "候选人管理",
      href: "/recruiters/candidates",
      icon: UsersIcon,
    },
    { label: "简历库", href: "/recruiters/resumes", icon: FileTextIcon },
    { label: "人岗匹配", href: "/recruiters/matching", icon: TargetIcon },
    { label: "账号与资料", href: "/account", icon: UsersIcon },
  ],
};

const ROLE_CONFIG: Record<
  WorkbenchRole,
  {
    workspaceLabel: string;
    navLabel: string;
    topbarSubtitle: string;
    roleLabel: string;
    avatarTone: AvatarTone;
  }
> = {
  seeker: {
    workspaceLabel: "求职者工作台",
    navLabel: "求职者工作台导航",
    topbarSubtitle: "继续向理想岗位靠近一步",
    roleLabel: "求职者",
    avatarTone: "blue",
  },
  recruiter: {
    workspaceLabel: "招聘方工作台",
    navLabel: "招聘方工作台导航",
    topbarSubtitle: "让每一次招聘决策更清晰",
    roleLabel: "招聘方",
    avatarTone: "navy",
  },
};

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

function getRootHref(role: WorkbenchRole) {
  return role === "seeker" ? "/job-seekers" : "/recruiters";
}

function isNavActive(pathname: string, href: string, rootHref: string) {
  if (href === rootHref) return pathname === rootHref;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarContent({
  role,
  pathname,
  onNavigate,
  onClose,
}: {
  role: WorkbenchRole;
  pathname: string;
  onNavigate: () => void;
  onClose?: () => void;
}) {
  const config = ROLE_CONFIG[role];
  const rootHref = getRootHref(role);

  return (
    <>
      <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-slate-200/70 px-5">
        <Link
          href="/"
          aria-label="AI Recruit 首页"
          onClick={onNavigate}
          className={`rounded-xl ${focusRing}`}
        >
          <Logo />
        </Link>
        {onClose ? (
          <button
            type="button"
            aria-label="关闭导航菜单"
            onClick={onClose}
            className={`grid h-11 w-11 place-items-center rounded-xl border border-slate-200 text-navy-950 transition-colors hover:bg-slate-50 lg:hidden ${focusRing}`}
          >
            <CloseIcon className="h-[1.125rem] w-[1.125rem]" />
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="px-3">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-slate-500">
            {role === "seeker" ? "JOB SEEKER" : "RECRUITER"}
          </p>
          <p className="mt-1.5 text-sm font-semibold text-navy-950">
            {config.workspaceLabel}
          </p>
        </div>

        <nav aria-label={config.navLabel} className="mt-5 space-y-1">
          {NAV_ITEMS[role].map((item) => {
            const Icon = item.icon;
            const active = isNavActive(pathname, item.href, rootHref);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 motion-reduce:transition-none ${focusRing} ${
                  active
                    ? "bg-navy-950 text-white shadow-lg shadow-navy-950/15"
                    : "text-slate-600 hover:bg-slate-100 hover:text-navy-950"
                }`}
              >
                <Icon
                  className={`h-[1.15rem] w-[1.15rem] shrink-0 transition-colors ${
                    active
                      ? "text-cyan-300"
                      : "text-slate-500 group-hover:text-blue-600"
                  }`}
                />
                <span>{item.label}</span>
                {active ? (
                  <span
                    aria-hidden="true"
                    className="ml-auto h-1.5 w-1.5 rounded-full bg-cyan-300"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 border-t border-slate-200/70 p-4">
        <div className="rounded-2xl border border-blue-100/80 bg-gradient-to-br from-blue-50 to-cyan-50/60 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-navy-950">
            <SparklesIcon className="h-4 w-4 text-blue-600" />
            AI Recruit 安全会话
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            简历、岗位与 AI 分析结果按当前账号隔离，请勿共享登录凭据。
          </p>
          <Link
            href="/"
            onClick={onNavigate}
            className={`mt-3 flex items-center justify-between rounded-xl border border-white bg-white px-3.5 py-2.5 text-sm font-medium text-navy-950 shadow-sm transition-all duration-200 hover:border-blue-200 hover:bg-blue-50/60 motion-reduce:transition-none ${focusRing}`}
          >
            <span className="flex items-center gap-2">
              <ArrowLeftIcon className="h-4 w-4" />
              返回首页
            </span>
          </Link>
        </div>
        <p className="mt-3 text-center text-[10px] text-slate-500">
          AI 求职与招聘辅助平台
        </p>
      </div>
    </>
  );
}

export function WorkbenchShell({
  role,
  user,
  children,
}: {
  role: WorkbenchRole;
  user: AuthUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activePopover, setActivePopover] = useState<"profile" | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const profileAreaRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const config = ROLE_CONFIG[role];

  const initials =
    Array.from(user.name.trim())[0]?.toUpperCase() ??
    (role === "seeker" ? "求" : "招");
  const roleLabel = user.title?.trim() || config.roleLabel;
  const topbarTitle =
    role === "seeker"
      ? `欢迎回来，${user.name}`
      : user.company
        ? `${user.company} · ${user.name}`
        : user.name;
  const profileMeta =
    role === "seeker"
      ? user.title?.trim() || "求职者账号"
      : user.company?.trim() || "招聘方账号";

  useEffect(() => {
    setMobileOpen(false);
    setActivePopover(null);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusTimer = window.setTimeout(() => {
      const focusable = mobileDrawerRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      focusable?.[0]?.focus();
    }, 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        mobileDrawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!activePopover) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (profileAreaRef.current?.contains(target)) return;
      setActivePopover(null);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setActivePopover(null);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activePopover]);

  function handleNavigate() {
    setMobileOpen(false);
    setActivePopover(null);
  }

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("logout failed");
      setActivePopover(null);
      router.replace("/login");
      router.refresh();
    } catch {
      setLogoutError("退出登录失败，请稍后重试。");
      setIsLoggingOut(false);
    }
  }

  const profileOpen = activePopover === "profile";
  const showEmailNotice =
    user.emailVerificationRequired && !user.emailVerifiedAt;
  const showAiConsentNotice = !user.aiConsentGranted;

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-navy-950">
      <aside
        aria-label="工作台侧栏"
        className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-slate-200/80 bg-white lg:flex"
      >
        <SidebarContent
          role={role}
          pathname={pathname}
          onNavigate={handleNavigate}
        />
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-[264px]">
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between gap-3 border-b border-slate-200/75 bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="打开导航菜单"
              aria-expanded={mobileOpen}
              aria-controls="workbench-mobile-navigation"
              onClick={() => {
                setActivePopover(null);
                setMobileOpen(true);
              }}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 text-navy-950 transition-colors hover:bg-slate-50 lg:hidden ${focusRing}`}
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-navy-950 sm:text-base lg:text-lg">
                {topbarTitle}
              </p>
              <p className="mt-0.5 hidden truncate text-xs text-slate-500 sm:block">
                {config.topbarSubtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div ref={profileAreaRef} className="relative">
              <button
                type="button"
                aria-label="个人信息"
                aria-haspopup="true"
                aria-expanded={profileOpen}
                aria-controls="workbench-profile-panel"
                onClick={() => setActivePopover(profileOpen ? null : "profile")}
                className={`flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 transition-colors hover:border-blue-200 hover:bg-blue-50/40 ${focusRing}`}
              >
                <Avatar
                  initials={initials}
                  tone={config.avatarTone}
                  size="sm"
                />
                <span className="hidden text-left md:block">
                  <span className="block text-xs font-semibold leading-4 text-navy-950">
                    {user.name}
                  </span>
                  <span className="block text-[10px] leading-4 text-slate-500">
                    {roleLabel}
                  </span>
                </span>
                <ChevronDownIcon
                  className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 motion-reduce:transition-none ${
                    profileOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {profileOpen ? (
                <div
                  id="workbench-profile-panel"
                  role="region"
                  aria-label="个人信息"
                  className="absolute right-0 top-[calc(100%+0.65rem)] z-50 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-navy-950/15"
                >
                  <div className="bg-gradient-to-br from-navy-950 to-blue-900 px-5 py-4 text-white">
                    <div className="flex items-center gap-3">
                      <Avatar
                        initials={initials}
                        tone={config.avatarTone}
                        className="ring-2 ring-white/15"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {user.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-blue-100/80">
                          {roleLabel}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1 p-3">
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600">
                      <p className="font-medium text-slate-700">
                        {config.workspaceLabel}
                      </p>
                      <p className="mt-0.5 break-all">{user.email}</p>
                      <p>{profileMeta}</p>
                    </div>
                    <Link
                      href="/"
                      onClick={handleNavigate}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy-950 ${focusRing}`}
                    >
                      <span className="flex items-center gap-2">
                        <ArrowLeftIcon className="h-4 w-4" />
                        返回首页
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-slate-500" />
                    </Link>
                    <Link
                      href="/account"
                      onClick={handleNavigate}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy-950 ${focusRing}`}
                    >
                      <span className="flex items-center gap-2">
                        <UsersIcon className="h-4 w-4" />
                        账号与资料
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-slate-500" />
                    </Link>
                    <Link
                      href="/account/usage"
                      onClick={handleNavigate}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy-950 ${focusRing}`}
                    >
                      <span className="flex items-center gap-2">
                        <ChartBarIcon className="h-4 w-4" />
                        AI 用量与费用
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-slate-500" />
                    </Link>
                    <Link
                      href="/account/plan"
                      onClick={handleNavigate}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy-950 ${focusRing}`}
                    >
                      <span className="flex items-center gap-2">
                        <SparklesIcon className="h-4 w-4" />
                        套餐与额度
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-slate-500" />
                    </Link>
                    <Link
                      href={`/feedback?from=${encodeURIComponent(pathname)}`}
                      onClick={handleNavigate}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy-950 ${focusRing}`}
                    >
                      <span className="flex items-center gap-2">
                        <FileTextIcon className="h-4 w-4" />
                        意见反馈
                      </span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-slate-500" />
                    </Link>
                    {logoutError ? (
                      <p
                        role="alert"
                        className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800"
                      >
                        {logoutError}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy-950 disabled:cursor-wait disabled:opacity-60 ${focusRing}`}
                    >
                      <span>{isLoggingOut ? "正在退出…" : "退出登录"}</span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-slate-500" />
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {showEmailNotice || showAiConsentNotice ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-[1480px] flex-col gap-1.5">
              {showEmailNotice ? (
                <p>
                  邮箱尚未验证，当前无法发起新的 AI 调用。
                  <Link
                    href="/account#email-verification"
                    className="ml-1 font-semibold text-amber-950 underline decoration-amber-400 underline-offset-2 hover:text-blue-800"
                  >
                    前往发送验证邮件
                  </Link>
                </p>
              ) : null}
              {showAiConsentNotice ? (
                <p>
                  尚未同意当前版本的 AI 数据处理授权。
                  <Link
                    href="/account#privacy-consent"
                    className="ml-1 font-semibold text-amber-950 underline decoration-amber-400 underline-offset-2 hover:text-blue-800"
                  >
                    阅读并同意后继续使用 AI
                  </Link>
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            aria-label="关闭导航菜单"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-navy-950/45 backdrop-blur-sm"
          />
          <div
            ref={mobileDrawerRef}
            id="workbench-mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label={`${config.workspaceLabel}导航`}
            className="absolute inset-y-0 left-0 flex w-[min(20rem,86vw)] flex-col bg-white shadow-2xl shadow-navy-950/25"
          >
            <SidebarContent
              role={role}
              pathname={pathname}
              onNavigate={handleNavigate}
              onClose={() => setMobileOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
