import assert from "node:assert/strict";
import test, { after, before } from "node:test";

import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import pg from "pg";

import {
  BASE_URL,
  TEST_DATABASE_URL,
  cleanupTestUsers,
  registerTestUser,
  type TestUser,
} from "../helpers/api";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const CHROME_PATH =
  process.env.CHROME_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

let browser: Browser;
let normalContext: BrowserContext;
let adminContext: BrowserContext;
let normalPage: Page;
let adminPage: Page;
const createdUsers: TestUser[] = [];
const browserErrors: string[] = [];

async function sessionValue(cookie: string) {
  const pair = cookie.split(";")[0] ?? "";
  const index = pair.indexOf("=");
  return index >= 0 ? pair.slice(index + 1) : "";
}

async function useCookie(context: BrowserContext, user: TestUser) {
  await context.clearCookies();
  await context.addCookies([
    {
      name: "ai_recruit_session",
      value: await sessionValue(user.cookie),
      url: BASE_URL!,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

function listenErrors(page: Page, label: string) {
  page.on("pageerror", (error) => browserErrors.push(`${label}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("favicon.ico")) {
      browserErrors.push(`${label}: ${message.text()}`);
    }
  });
}

async function waitHydrated(target: Page) {
  await target
    .locator('html[data-hydrated="true"]')
    .waitFor({ state: "attached", timeout: 30_000 });
}

before(async () => {
  browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  normalContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  normalPage = await normalContext.newPage();
  adminPage = await adminContext.newPage();
  listenErrors(normalPage, "normal");
  listenErrors(adminPage, "admin");
});

after(async () => {
  await normalContext?.close().catch(() => undefined);
  await adminContext?.close().catch(() => undefined);
  await browser?.close().catch(() => undefined);
  await cleanupTestUsers(createdUsers);
});

test("用户可查看套餐点数、提交反馈，管理员可搜索用户并调整点数", async () => {
  const [normal, admin] = await Promise.all([
    registerTestUser("ui-wallet", "seeker"),
    registerTestUser("ui-admin", "seeker"),
  ]);
  createdUsers.push(normal, admin);

  const db = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await db.connect();
  try {
    await db.query(
      `INSERT INTO admin_memberships (user_id, role, status)
       VALUES ($1, 'owner', 'active')
       ON CONFLICT (user_id) DO UPDATE SET role = 'owner', status = 'active'`,
      [admin.id],
    );
  } finally {
    await db.end();
  }

  await useCookie(normalContext, normal);
  await normalPage.goto(`${BASE_URL}/account/plan`, { waitUntil: "domcontentloaded" });
  await waitHydrated(normalPage);
  await normalPage.getByRole("heading", { name: "看清每次 AI 使用需要多少点数" }).waitFor();
  await normalPage.getByRole("heading", { name: "当前套餐", exact: true }).waitFor();
  await normalPage.getByText("内测体验版").first().waitFor();
  await normalPage.getByText("功能点数说明").waitFor();

  const feedbackMessage = `浏览器反馈：额度页面已经可用，希望后续能查看更长的历史记录（${Date.now()}）`;
  await normalPage.goto(`${BASE_URL}/feedback?from=%2Faccount%2Fplan`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(normalPage);
  await normalPage.getByPlaceholder(/请描述遇到的问题/).fill(feedbackMessage);
  await normalPage.getByRole("button", { name: "5", exact: true }).click();
  await normalPage.getByRole("button", { name: "提交反馈" }).click();
  await normalPage.getByText("感谢反馈，我们已经收到").waitFor();

  await useCookie(adminContext, admin);
  await adminPage.goto(`${BASE_URL}/ops`, { waitUntil: "domcontentloaded" });
  await waitHydrated(adminPage);
  await adminPage.getByRole("heading", { name: "运营后台" }).waitFor();
  await adminPage.getByText("用户与点数调整").waitFor();
  await adminPage.getByText("内测邀请码").waitFor();
  await adminPage.getByText(feedbackMessage, { exact: true }).waitFor();

  await adminPage.getByPlaceholder("按邮箱或姓名搜索").fill(normal.email);
  await adminPage.getByRole("button", { name: "搜索", exact: true }).click();
  await adminPage.getByText(normal.email, { exact: true }).first().click();
  await adminPage.getByPlaceholder("点数 ±").fill("5");
  await adminPage.getByPlaceholder("调整原因（必填）").fill("浏览器验收发放");
  await adminPage.getByRole("button", { name: "提交调整" }).click();
  await adminPage.getByText(`已为 ${normal.email} 发放 5 点。`).waitFor();

  await useCookie(normalContext, normal);
  await normalPage.goto(`${BASE_URL}/account/plan`, { waitUntil: "domcontentloaded" });
  await waitHydrated(normalPage);
  await normalPage.getByRole("heading", { name: "看清每次 AI 使用需要多少点数" }).waitFor();
  const wallet = await normalPage.evaluate(async () => {
    const response = await fetch("/api/account/commercial");
    return response.json();
  });
  assert.equal(wallet?.data?.balance, 45);
  assert.deepEqual(browserErrors, []);
});
