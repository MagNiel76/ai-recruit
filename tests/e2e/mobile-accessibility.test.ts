import assert from "node:assert/strict";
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
  type TestUser,
} from "../helpers/api";

const CHROME_PATH =
  process.env.CHROME_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

let browser: Browser;
let context: BrowserContext;
let page: Page;
const users: Array<Pick<TestUser, "id" | "email">> = [];
const errors: string[] = [];

function sessionValue(cookie: string) {
  const pair = cookie.split(";")[0] ?? "";
  const index = pair.indexOf("=");
  return index >= 0 ? pair.slice(index + 1) : "";
}

async function waitHydrated(target: Page) {
  await target
    .locator('html[data-hydrated="true"]')
    .waitFor({ state: "attached", timeout: 30_000 });
}

async function assertNoHorizontalOverflow(target: Page, label: string) {
  const overflow = await target.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    overflow.scrollWidth <= overflow.clientWidth + 1,
    `${label} 出现横向溢出：${overflow.scrollWidth} > ${overflow.clientWidth}`,
  );
}

before(async () => {
  browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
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

test("手机端首页：跳过链接、导航抽屉键盘关闭、无横向溢出", async () => {
  await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
  await waitHydrated(page);
  await assertNoHorizontalOverflow(page, "首页");

  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement?.textContent?.trim()),
    "跳到主要内容",
  );

  const menuButton = page.locator(
    'button[aria-controls="mobile-navigation"]',
  );
  const box = await menuButton.boundingBox();
  assert.ok(box && box.height >= 44 && box.width >= 44);
  await menuButton.click();
  await page.getByRole("navigation", { name: "移动端导航" }).waitFor();
  assert.equal(await menuButton.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      document.querySelector('button[aria-controls="mobile-navigation"]')
        ?.getAttribute("aria-expanded") === "false",
  );
});

test("手机端登录页：表单触控目标、键盘聚焦与无溢出", async () => {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
  await waitHydrated(page);
  await assertNoHorizontalOverflow(page, "登录页");
  const submit = page.locator('button[type="submit"]').first();
  const submitBox = await submit.boundingBox();
  assert.ok(submitBox && submitBox.height >= 44);
  const emailInput = page.getByPlaceholder("name@example.com");
  const emailBox = await emailInput.boundingBox();
  assert.ok(emailBox && emailBox.height >= 44);
  await emailInput.focus();
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("type")),
    "email",
  );
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("type")),
    "password",
  );
});

test("手机端工作台导航：打开、焦点进入、Escape 关闭且无溢出", async () => {
  const seeker = await registerTestUser("e2e-mobile-a11y", "seeker");
  users.push({ id: seeker.id, email: seeker.email });
  await context.clearCookies();
  await context.addCookies([
    {
      name: "ai_recruit_session",
      value: sessionValue(seeker.cookie),
      url: BASE_URL!,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.goto(`${BASE_URL}/job-seekers`, {
    waitUntil: "domcontentloaded",
  });
  await waitHydrated(page);
  await assertNoHorizontalOverflow(page, "求职者工作台");
  const menuButton = page.locator(
    'button[aria-controls="workbench-mobile-navigation"]',
  );
  const box = await menuButton.boundingBox();
  assert.ok(box && box.height >= 44 && box.width >= 44);
  await menuButton.click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const closeButton = dialog.getByRole("button", { name: "关闭导航菜单" });
  assert.ok((await closeButton.count()) >= 1);
  await page.waitForTimeout(150);
  assert.equal(
    await page.evaluate(() =>
      Boolean(document.activeElement?.closest('[role="dialog"]')),
    ),
    true,
  );
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
});

test("浏览器流程没有未捕获异常或控制台错误", () => {
  assert.deepEqual(errors, []);
});
