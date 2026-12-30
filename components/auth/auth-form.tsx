"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowRightIcon,
  CheckIcon,
  FileTextIcon,
  SparklesIcon,
  TargetIcon,
  UsersIcon,
} from "@/components/icons";
import { Logo } from "@/components/logo";
import type {
  AuthResponse,
  UserRole,
} from "@/lib/auth/types";
import { trackFirstPartyEvent } from "@/lib/analytics";

type AuthMode = "login" | "register";

const benefits = [
  {
    icon: FileTextIcon,
    title: "简历与档案",
    description: "PDF、DOCX 真实解析，AI 深度分析按账号保存。",
  },
  {
    icon: SparklesIcon,
    title: "有证据的 AI 分析",
    description: "优势、风险与面试问题尽量附简历原文依据。",
  },
  {
    icon: TargetIcon,
    title: "透明的人岗匹配",
    description: "固定评分权重与维度分数，推荐理由可追溯。",
  },
  {
    icon: UsersIcon,
    title: "双端独立工作台",
    description: "求职者与招聘方角色隔离，数据各归其主。",
  },
];

function safeNextPath(nextPath: string | undefined, role: UserRole) {
  const roleHome = role === "recruiter" ? "/recruiters" : "/job-seekers";
  if (
    nextPath &&
    nextPath.startsWith(roleHome) &&
    !nextPath.startsWith("//")
  ) {
    return nextPath;
  }
  return roleHome;
}

export function AuthForm({
  mode,
  nextPath,
}: {
  mode: AuthMode;
  nextPath?: string;
}) {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>(
    nextPath?.startsWith("/recruiters") ? "recruiter" : "seeker",
  );
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [acceptAi, setAcceptAi] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isLogin = mode === "login";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    if (!isLogin && (!acceptLegal || !acceptAi)) {
      setError(
        "请先阅读并勾选同意用户协议、隐私政策和 AI 数据处理授权，再创建账号。",
      );
      return;
    }
    setIsSubmitting(true);
    if (!isLogin) trackFirstPartyEvent("register_started");

    try {
      const response = await fetch(
        isLogin ? "/api/auth/login" : "/api/auth/register",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isLogin
              ? { email, password, mfaCode: mfaCode.trim() || undefined }
              : {
                  role,
                  name,
                  email,
                  password,
                  company: role === "recruiter" ? company : undefined,
                  title: title || undefined,
                  acceptTerms: acceptLegal,
                  acceptPrivacy: acceptLegal,
                  acceptAiProcessing: acceptAi,
                  inviteCode: inviteCode.trim() || undefined,
                },
          ),
        },
      );

      let payload: AuthResponse | null = null;
      try {
        payload = (await response.json()) as AuthResponse;
      } catch {
        payload = null;
      }

      if (!payload) {
        setError("服务返回了无法识别的内容，请稍后重试。");
        return;
      }
      if (!response.ok || !payload.ok) {
        const errorCode = !payload.ok ? payload.error.code : "";
        if (
          isLogin &&
          (errorCode === "MFA_REQUIRED" ||
            errorCode === "MFA_INVALID" ||
            errorCode === "MFA_LOCKED")
        ) {
          setMfaRequired(true);
          setError(
            !payload.ok
              ? payload.error.message
              : "请输入管理员二次认证验证码。",
          );
          return;
        }
        setError(
          !payload.ok
            ? payload.error.message
            : "操作失败，请稍后重试。",
        );
        return;
      }

      router.replace(safeNextPath(nextPath, payload.user.role));
      router.refresh();
    } catch {
      setError("无法连接服务，请检查网络后重试。");
    } finally {
      setIsSubmitting(false);
    }
  }

  const switchHref = `${
    isLogin ? "/register" : "/login"
  }${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""}`;

  return (
    <div className="min-h-screen bg-[#f4f7fb] lg:grid lg:grid-cols-[minmax(390px,0.92fr)_minmax(0,1.08fr)]">
      <aside className="relative hidden overflow-hidden bg-navy-950 px-10 py-10 text-white lg:flex lg:flex-col xl:px-14 xl:py-12">
        <div
          aria-hidden="true"
          className="navy-grid pointer-events-none absolute inset-0 opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-16 h-72 w-72 rounded-full bg-blue-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-0 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl"
        />

        <div className="relative">
          <Logo tone="light" showBadge />
        </div>

        <div className="relative my-auto py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
            AI RECRUITING PLATFORM
          </p>
          <h1 className="mt-4 max-w-lg text-3xl font-semibold leading-tight tracking-[-0.035em] xl:text-[2.5rem]">
            让招聘更有依据，
            <br />
            让求职更有方向。
          </h1>
          <p className="mt-4 max-w-md text-sm leading-7 text-blue-100/75">
            把简历、岗位、匹配与面试准备连接到同一个 AI
            工作台。每个账号拥有独立的数据空间，真实模型结果可追溯、可复核。
          </p>

          <div className="mt-9 grid gap-4">
            {benefits.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <div key={benefit.title} className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/10 text-cyan-300 ring-1 ring-white/10">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {benefit.title}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-blue-100/65">
                      {benefit.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-[11px] leading-5 text-blue-100/55">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
            <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
          </span>
          DeepSeek API Key 只保存在服务端，不会发送到浏览器。
        </div>
      </aside>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-h-screen flex-col px-4 py-6 outline-none sm:px-8 lg:px-12 lg:py-8"
      >
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="lg:hidden" aria-label="AI Recruit 首页">
            <Logo />
          </Link>
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-slate-500 transition-colors hover:bg-white hover:text-navy-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            返回首页
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-[470px]">
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
                {isLogin ? "WELCOME BACK" : "CREATE ACCOUNT"}
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-navy-950 sm:text-3xl">
                {isLogin ? "登录 AI Recruit" : "创建你的 AI Recruit 账号"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {isLogin
                  ? "登录后继续管理你的简历、岗位、匹配记录与面试练习。"
                  : "选择求职者或招聘方身份，注册后会自动进入对应工作台。"}
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_24px_70px_-48px_rgba(6,22,46,0.45)] sm:p-7">
              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin ? (
                  <fieldset>
                    <legend className="text-xs font-semibold text-slate-700">
                      选择身份
                    </legend>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {[
                        {
                          value: "seeker" as const,
                          label: "我是求职者",
                          hint: "优化简历、匹配岗位、模拟面试",
                        },
                        {
                          value: "recruiter" as const,
                          label: "我是招聘方",
                          hint: "解析候选人、管理岗位、AI 匹配",
                        },
                      ].map((option) => {
                        const active = role === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setRole(option.value)}
                            className={`rounded-2xl border px-3 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                              active
                                ? "border-blue-300 bg-blue-50 text-navy-950 shadow-sm ring-1 ring-blue-100"
                                : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-slate-50"
                            }`}
                          >
                            <span className="block text-sm font-semibold">
                              {option.label}
                            </span>
                            <span className="mt-1 block text-[11px] leading-5 text-slate-500">
                              {option.hint}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[11px] leading-5 text-slate-500">
                      提示：账号身份注册后不能自行更改，请根据实际用途选择。招聘方账号也可以先创建岗位、再导入候选人简历。
                    </p>
                  </fieldset>
                ) : null}

                {!isLogin ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">
                        姓名
                      </span>
                      <input
                        required
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="name"
                        maxLength={50}
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                        placeholder="真实姓名或常用称呼"
                      />
                    </label>
                    {role === "recruiter" ? (
                      <label className="block">
                        <span className="text-xs font-semibold text-slate-700">
                          公司 / 团队
                        </span>
                        <input
                          required
                          value={company}
                          onChange={(event) => setCompany(event.target.value)}
                          autoComplete="organization"
                          maxLength={100}
                          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                          placeholder="例如：星云科技招聘团队"
                        />
                      </label>
                    ) : (
                      <label className="block">
                        <span className="text-xs font-semibold text-slate-700">
                          当前职位 / 求职方向
                        </span>
                        <input
                          value={title}
                          onChange={(event) => setTitle(event.target.value)}
                          maxLength={60}
                          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                          placeholder="例如：数据分析师"
                        />
                      </label>
                    )}
                  </div>
                ) : null}

                {!isLogin && role === "recruiter" ? (
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">
                      你的职位（选填）
                    </span>
                    <input
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      autoComplete="organization-title"
                      maxLength={60}
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      placeholder="例如：招聘负责人"
                    />
                  </label>
                ) : null}

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    邮箱
                  </span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    maxLength={320}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    placeholder="name@example.com"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    密码
                  </span>
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete={isLogin ? "current-password" : "new-password"}
                    minLength={isLogin ? undefined : 8}
                    maxLength={72}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    placeholder={isLogin ? "输入密码" : "至少 8 个字符"}
                  />
                  {!isLogin ? (
                    <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">
                      8 个字符以上，且不超过 72 个字节。请勿在其他网站复用同一密码。
                    </span>
                  ) : null}
                </label>

                {isLogin && mfaRequired ? (
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">
                      管理员二次认证验证码
                    </span>
                    <input
                      required
                      value={mfaCode}
                      onChange={(event) => setMfaCode(event.target.value)}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={20}
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      placeholder="6 位动态验证码或一次性恢复码"
                    />
                  </label>
                ) : null}

                {!isLogin ? (
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">
                      邀请码（邀请制内测必填）
                    </span>
                    <input
                      value={inviteCode}
                      onChange={(event) => setInviteCode(event.target.value)}
                      autoComplete="off"
                      maxLength={80}
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-navy-950 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      placeholder="没有邀请码请联系运营人员"
                    />
                    <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">
                      公开环境默认仅允许持邀请码的邮箱注册；本地开发未要求邀请码时此项可留空。
                    </span>
                  </label>
                ) : null}

                {isLogin ? (
                  <div className="text-right">
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      忘记密码？
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs leading-6 text-slate-600">
                    <div className="flex items-start gap-2.5">
                      <input
                        id="accept-legal"
                        type="checkbox"
                        checked={acceptLegal}
                        onChange={(event) =>
                          setAcceptLegal(event.target.checked)
                        }
                        disabled={isSubmitting}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <p>
                        <label htmlFor="accept-legal" className="font-medium text-slate-700">
                          我已阅读并同意
                        </label>{" "}
                        <Link
                          href="/legal/terms"
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-blue-700 hover:text-blue-800"
                        >
                          用户协议
                        </Link>{" "}
                        和{" "}
                        <Link
                          href="/legal/privacy"
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-blue-700 hover:text-blue-800"
                        >
                          隐私政策
                        </Link>
                        。
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <input
                        id="accept-ai"
                        type="checkbox"
                        checked={acceptAi}
                        onChange={(event) =>
                          setAcceptAi(event.target.checked)
                        }
                        disabled={isSubmitting}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <p>
                        <label htmlFor="accept-ai" className="font-medium text-slate-700">
                          我已阅读并同意
                        </label>{" "}
                        <Link
                          href="/legal/ai-processing"
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-blue-700 hover:text-blue-800"
                        >
                          AI 数据处理授权
                        </Link>
                        ，理解简历/岗位/回答文本会发送给 DeepSeek
                        处理，结果需要人工复核。
                      </p>
                    </div>
                  </div>
                )}

                {error ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900"
                  >
                    {error}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/15 transition-all hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
                >
                  {isSubmitting ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                      />
                      {isLogin ? "正在登录…" : "正在创建账号…"}
                    </>
                  ) : (
                    <>
                      {isLogin ? "登录" : "创建账号并进入工作台"}
                      <ArrowRightIcon className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-500">
                {isLogin ? "还没有账号？" : "已经有账号？"}{" "}
                <Link
                  href={switchHref}
                  className="font-semibold text-blue-700 transition-colors hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {isLogin ? "注册新账号" : "直接登录"}
                </Link>
              </p>
            </div>

            <p className="mt-4 text-center text-[11px] leading-5 text-slate-500">
              {isLogin
                ? "登录后可查看和管理自己的数据；请勿共享登录凭据。"
                : "注册成功后可在账号与资料中管理密码、邮箱验证和 AI 数据处理授权。真实简历请确保已获得本人授权。"}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
