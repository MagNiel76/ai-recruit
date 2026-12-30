import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";

import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright-core";

import {
  BASE_URL,
  cleanupTestUsers,
  registerTestUser,
  request,
  type TestUser,
} from "../helpers/api";

const CHROME_PATH =
  process.env.CHROME_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const fixtures = path.join(process.cwd(), "tests", "fixtures");

let browser: Browser;
let context: BrowserContext;
let page: Page;
const users: TestUser[] = [];
const errors: string[] = [];

function sessionValue(cookie: string) {
  const pair = cookie.split(";")[0] ?? "";
  const index = pair.indexOf("=");
  return index >= 0 ? pair.slice(index + 1) : "";
}

async function useUser(user: TestUser) {
  await context.clearCookies();
  await context.addCookies([
    {
      name: "ai_recruit_session",
      value: sessionValue(user.cookie),
      url: BASE_URL!,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

async function waitHydrated(target: Page) {
  await target
    .locator('html[data-hydrated="true"]')
    .waitFor({ state: "attached", timeout: 30_000 });
}

before(async () => {
  browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("favicon.ico")) {
      errors.push(`console: ${message.text()}`);
    }
  });
});

after(async () => {
  await context?.close().catch(() => undefined);
  await browser?.close().catch(() => undefined);
  await cleanupTestUsers(users);
});

test("招聘方浏览器流程：上传解析简历、候选人可见并收藏", async () => {
  const recruiter = await registerTestUser("e2e-core-recruiter", "recruiter");
  users.push(recruiter);
  await useUser(recruiter);
  await page.goto(`${BASE_URL}/recruiters/resume-parser`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(page);
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.join(fixtures, "recruiter_resume.pdf"));
  await page.getByRole("button", { name: "开始解析" }).click();
  await page.getByText("解析完成").waitFor({ timeout: 60_000 });
  await page.getByRole("button", { name: "上传另一份简历" }).waitFor();

  const candidates = await request("/api/recruiters/candidates", {
    cookie: recruiter.cookie,
  });
  assert.equal(candidates.status, 200);
  const candidate = candidates.json?.data?.[0];
  assert.ok(candidate?.id && candidate?.name, "浏览器上传后应保存候选人");
  await page.goto(`${BASE_URL}/recruiters/candidates`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(page);
  await page.getByText(candidate.name, { exact: true }).first().waitFor();
  const favorite = page.getByRole("button", {
    name: `收藏 ${candidate.name}`,
  });
  await favorite.click();
  await page
    .getByRole("button", { name: `取消收藏 ${candidate.name}` })
    .waitFor();

  await page.goto(`${BASE_URL}/recruiters/resumes`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(page);
  await page.getByText("recruiter_resume.pdf").waitFor();
});

test("求职者浏览器流程：上传简历并在账号页看到数据导出入口", async () => {
  const seeker = await registerTestUser("e2e-core-seeker", "seeker");
  users.push(seeker);
  await useUser(seeker);
  await page.goto(`${BASE_URL}/job-seekers/resume`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(page);
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.join(fixtures, "seeker_resume.docx"));
  await page.getByText("seeker_resume.docx").first().waitFor({ timeout: 60_000 });
  const resumes = await request("/api/job-seekers/resumes", {
    cookie: seeker.cookie,
  });
  assert.equal(resumes.status, 200);
  assert.ok(Array.isArray(resumes.json?.data) && resumes.json.data.length === 1);

  await page.goto(`${BASE_URL}/account`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(page);
  await page.getByRole("link", { name: "导出我的数据" }).waitFor();
  await page.getByText("注销账号").first().waitFor();
});

test("浏览器流程没有未捕获异常或控制台错误", () => {
  assert.deepEqual(errors, []);
});
