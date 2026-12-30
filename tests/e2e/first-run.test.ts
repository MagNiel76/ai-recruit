import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";

import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";

import {
  BASE_URL,
  TEST_PASSWORD,
  cleanupTestUsers,
  registerTestUser,
  testEmail,
  uploadResume,
  type TestUser,
} from "../helpers/api";
import { waitForMailLink } from "../helpers/mail";

const CHROME_PATH =
  process.env.CHROME_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(process.cwd(), "test-results");

let browser: Browser;
let context: BrowserContext;
let page: Page;
const createdUsers: Array<Pick<TestUser, "id" | "email">> = [];
const browserErrors: string[] = [];

async function waitHydrated(target: Page) {
  await target
    .locator('html[data-hydrated="true"]')
    .waitFor({ state: "attached", timeout: 30_000 });
}

async function sessionValue(cookie: string) {
  const pair = cookie.split(";")[0] ?? "";
  const index = pair.indexOf("=");
  return index >= 0 ? pair.slice(index + 1) : "";
}

before(async () => {
  browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });
});

after(async () => {
  await context?.close().catch(() => undefined);
  await browser?.close().catch(() => undefined);
  await cleanupTestUsers(createdUsers);
});

test("新用户按招聘方意图进入注册并看到真实流程引导", async () => {
  context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  page = await context.newPage();
  page.on("pageerror", (error) => browserErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("favicon.ico")) {
      browserErrors.push(`console: ${message.text()}`);
    }
  });

  const email = testEmail("e2e-recruiter", "recruiter");
  await page.goto(`${BASE_URL}/register?next=%2Frecruiters`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(page);
  await page.getByRole("heading", { name: "创建你的 AI Recruit 账号" }).waitFor();
  assert.match(
    (await page.locator('button[aria-pressed="true"]').textContent()) ?? "",
    /我是招聘方/,
  );

  await page.getByPlaceholder("真实姓名或常用称呼").fill("端到端招聘方");
  await page.getByPlaceholder("例如：星云科技招聘团队").fill("端到端测试团队");
  await page.getByPlaceholder("例如：招聘负责人").fill("招聘经理");
  await page.getByPlaceholder("name@example.com").fill(email);
  await page.getByPlaceholder("至少 8 个字符").fill(TEST_PASSWORD);
  await page.locator("#accept-legal").check();
  await page.locator("#accept-ai").check();
  await page.getByRole("button", { name: "创建账号并进入工作台" }).click();
  await page.waitForURL("**/recruiters", { timeout: 30_000 });
  await page.getByText("开始使用：完成一次完整招聘评估").waitFor();
  await page.getByText("已完成 0 / 4").waitFor();
  await page.getByRole("link", { name: /创建第一个岗位/ }).waitFor();

  const me = await page.evaluate(async () => {
    const response = await fetch("/api/auth/me");
    return response.json();
  });
  assert.equal(me?.user?.role, "recruiter");
  createdUsers.push({ id: me.user.id, email });
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "batch1-recruiter-onboarding.png"),
  });
});

test("求职者首页会随真实数据更新下一步，并显示直达 AI 诊断入口", async () => {
  await context.clearCookies();
  const seeker = await registerTestUser("e2e-seeker", "seeker");
  createdUsers.push({ id: seeker.id, email: seeker.email });
  await context.addCookies([
    {
      name: "ai_recruit_session",
      value: await sessionValue(seeker.cookie),
      url: BASE_URL!,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);

  await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "进入工作台" }).waitFor();
  await page.goto(`${BASE_URL}/job-seekers`, { waitUntil: "domcontentloaded" });
  await waitHydrated(page);
  await page.getByText("开始使用：完成一次完整求职准备").waitFor();
  await page.getByText("已完成 0 / 5").waitFor();
  await page.getByRole("link", { name: /上传第一份简历/ }).waitFor();
  await page.getByRole("link", { name: "AI 简历诊断" }).first().waitFor();

  const upload = await uploadResume("seeker", seeker.cookie, "seeker_resume.docx");
  assert.equal(upload.status, 201);
  const resumeId = upload.json?.resumeId;
  assert.match(resumeId, /^[0-9a-f-]{36}$/i);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("开始使用：完成一次完整求职准备").waitFor();
  await page.getByText("已完成 1 / 5").waitFor();
  const diagnosisLink = page.getByRole("link", { name: /开始 AI 简历诊断/ });
  await diagnosisLink.waitFor();
  assert.ok(
    (await diagnosisLink.getAttribute("href"))?.includes(
      `/job-seekers/resume-analysis?resumeId=${resumeId}`,
    ),
  );

  await page.goto(
    `${BASE_URL}/job-seekers/resume-analysis?resumeId=${resumeId}`,
    { waitUntil: "domcontentloaded" },
  );
  await waitHydrated(page);
  await page.getByText("选择要诊断的简历").waitFor();
  await page.getByRole("button", { name: "开始 AI 简历诊断" }).waitFor();
  assert.equal(
    await page.evaluate(() => document.querySelectorAll("#ai-analysis").length),
    1,
  );
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "batch1-seeker-diagnosis-entry.png"),
  });

  const verifyMail = await waitForMailLink({
    to: seeker.email,
    kind: "verify-email",
  });
  await page.goto(verifyMail.link, { waitUntil: "domcontentloaded" });
  await waitHydrated(page);
  await page.getByRole("button", { name: "确认验证邮箱" }).click();
  await page.getByText("邮箱验证成功").waitFor();
  await page.goto(`${BASE_URL}/account`, { waitUntil: "domcontentloaded" });
  await waitHydrated(page);
  await page.getByText("隐私与 AI 授权").waitFor();
  await page.getByText("当前版本已同意").waitFor();
  await page.getByText("邮箱验证").waitFor();
  await page.getByText("已验证", { exact: true }).waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE_URL}/job-seekers`, { waitUntil: "domcontentloaded" });
  await waitHydrated(page);
  await page.getByText("开始使用：完成一次完整求职准备").waitFor();
  const overflow = await page.evaluate(() => ({
    inner: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert.ok(overflow.document <= overflow.inner + 1);
  assert.ok(overflow.body <= overflow.inner + 1);

  await page.getByRole("button", { name: "打开导航菜单" }).click();
  await page.getByRole("dialog").waitFor();
  await page.getByRole("link", { name: "AI 简历诊断" }).last().waitFor();
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, "batch1-mobile-dashboard.png"),
  });
});

test("忘记密码、重置密码与使用新密码登录可通过浏览器完成", async () => {
  await context.clearCookies();
  const user = await registerTestUser("e2e-reset", "seeker");
  createdUsers.push({ id: user.id, email: user.email });
  await context.clearCookies();

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${BASE_URL}/forgot-password`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(page);
  await page.getByPlaceholder("name@example.com").fill(user.email);
  await page.getByRole("button", { name: "发送密码重置邮件" }).click();
  await page.getByText("如果该邮箱已注册").waitFor({ timeout: 15_000 });

  const resetMail = await waitForMailLink({
    to: user.email,
    kind: "reset-password",
  });
  await page.goto(resetMail.link, { waitUntil: "domcontentloaded" });
  await waitHydrated(page);
  const newPassword = "QaReset!Browser123";
  await page.getByPlaceholder("至少 8 个字符").fill(newPassword);
  await page.getByPlaceholder("再次输入新密码").fill(newPassword);
  await page.getByRole("button", { name: "设置新密码" }).click();
  await page.getByText("密码已重置").waitFor({ timeout: 15_000 });
  await page.getByRole("link", { name: "使用新密码登录" }).click();
  await page.waitForURL("**/login", { timeout: 30_000 });
  await page.getByPlaceholder("name@example.com").fill(user.email);
  await page.getByPlaceholder("输入密码").fill(newPassword);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL("**/job-seekers", { timeout: 30_000 });
  await page.getByText("开始使用：完成一次完整求职准备").waitFor();
});

test("浏览器流程没有未捕获异常或控制台错误", () => {
  assert.deepEqual(browserErrors, []);
});
