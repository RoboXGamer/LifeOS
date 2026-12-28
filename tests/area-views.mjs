import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const dir = "test-results/area-views";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const local = (url) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
  ["5173", "3210", "3211"].includes(url.port);
await page.route(
  (url) => !local(url),
  (route) => route.abort(),
);
await page.routeWebSocket(
  (url) => !local(url),
  (socket) => socket.close(),
);
page.setDefaultTimeout(7500);
const errors = [];
page.on("pageerror", (error) => {
  errors.push(error.message);
  console.error(error);
});
const button = (name) => page.getByRole("button", { name, exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const shot = async (name) => {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document
        .getAnimations()
        .filter(
          (animation) => animation.effect?.getTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished),
    );
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: dir + "/" + name + ".png" });
};
const view = async (name) => {
  await link(name).click();
  await page
    .locator(".area-view-links a[aria-current=page]")
    .filter({ hasText: name })
    .waitFor();
};
try {
  await page.goto("http://localhost:5173/app");
  await button("Create a new Area").click();
  const name = "Study and research projects for the coming year";
  const newArea = page.getByLabel("New Area name");
  await newArea.fill(name);
  await newArea.press("Enter");
  await link("Open " + name).click();
  await page.getByRole("table", { name }).waitFor();
  const base = page.url().split("?")[0];
  await shot("empty");
  const layoutKey = "lifeos.area." + base.split("/").pop() + ".layout";
  await page.evaluate((key) => localStorage.setItem(key, "board"), layoutKey);
  await page.goto(base);
  await page.locator(".personal-lanes").waitFor();
  await page.evaluate((key) => localStorage.setItem(key, "list"), layoutKey);
  await page.goto(base);
  await page.getByRole("table", { name }).waitFor();
  await button("Area actions").press("Enter");
  await page.getByRole("menuitem", { name: /Export area as JSON/ }).waitFor();
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "Area actions",
  );
  await view("Board");
  const input = page.locator(".personal-lanes input[name=title]");
  await input.first().waitFor();
  assert.equal(await input.count(), 3);
  const tops = async (locator) =>
    locator.evaluateAll((elements) =>
      elements.map((el) => el.getBoundingClientRect().top),
    );
  for (const locator of [page.locator(".personal-lanes h3"), input]) {
    const ys = await tops(locator);
    assert(Math.max(...ys) - Math.min(...ys) <= 1);
  }
  assert.equal(await page.getByText("Drop a task here").count(), 0);
  for (const [index, title] of [
    "Read textbook",
    "Review article",
    "Write paper",
  ].entries()) {
    await input.nth(index).fill(title);
    await input.nth(index).press("Enter");
  }
  const cards = page.locator(
    ".personal-lanes article[data-task]:not([data-task^=temp-])",
  );
  await cards.nth(2).waitFor();
  await button("Filter").click();
  await page.getByLabel("Completed tasks").selectOption("hidden");
  await shot("filter");
  await page.keyboard.press("Escape");
  await button("Remove Hide done").waitFor();
  assert.equal(await input.count(), 2);
  await view("Calendar");
  await page.getByText("Undated (2)").waitFor();
  await view("Table");
  await button("Remove Hide done").waitFor();
  assert.equal(await page.locator(".area-table-row").count(), 2);
  await view("Board");
  await button("Remove Hide done").waitFor();
  assert.equal(await input.count(), 2);
  await button("Clear filters").click();
  assert.equal(await input.count(), 3);
  await button("View options").click();
  await page.getByLabel("Collapse completed lanes").check();
  await page.locator(".lane-folded").waitFor();
  await page.getByLabel("Collapse completed lanes").uncheck();
  await page.getByLabel("Lane layout").selectOption("Grouped list");
  await page.locator('.personal-board[data-layout="Grouped list"]').waitFor();
  await shot("grouped");
  await page.getByLabel("Lane layout").selectOption("Columns");
  await page.keyboard.press("Escape");
  await shot("board");
  await cards.first().locator("strong").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit task" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "hidden" });
  await button("Move Review article").click();
  await page.getByLabel("Destination lane").selectOption({ index: 0 });
  await page
    .getByLabel("Position")
    .selectOption({ label: "Before Read textbook" });
  await button("Move task").click();
  await page.waitForFunction(
    () =>
      document.querySelector(".personal-lanes article strong")?.textContent ===
      "Review article",
  );
  const search = page.getByLabel("Search this Area");
  await search.fill("textbook");
  await cards.first().getByText("Read textbook").click();
  await button("Close inspector").waitFor();
  const item = new URL(page.url()).searchParams.get("item");
  assert(item);
  await view("Calendar");
  await page.getByText("Undated (1)").click();
  await page.locator(".calendar-summary").getByText("Read textbook").waitFor();
  await shot("calendar");
  await view("Table");
  assert.equal(new URL(page.url()).searchParams.get("item"), item);
  assert.equal(await search.inputValue(), "textbook");
  await button("Close inspector").click();
  await button("Clear search").click();
  await page.locator(".area-table-row").nth(2).waitFor();
  await shot("table");
  const trigger = button("Task actions for Read textbook");
  await trigger.press("Enter");
  await page.getByRole("menuitem", { name: "Mark done" }).click();
  await page.getByRole("checkbox", { name: "Reopen Read textbook" }).waitFor();
  await page.getByRole("checkbox", { name: "Reopen Read textbook" }).click();
  await page
    .getByRole("checkbox", { name: "Complete Read textbook" })
    .waitFor();
  assert.equal(await button("Close inspector").count(), 0);
  await view("Calendar");
  await button("Month").click();
  await button("Next period").click();
  const period = await page.locator(".calendar-navigation strong").innerText();
  await page.reload();
  await page.locator(".month-product-calendar").waitFor();
  assert.equal(
    await page.locator(".calendar-navigation strong").innerText(),
    period,
  );
  await view("Board");
  await page.goBack();
  await page.locator(".month-product-calendar").waitFor();
  await view("Board");
  await page.goto(base);
  await cards.nth(2).waitFor();
  await page.setViewportSize({ width: 320, height: 744 });
  await shot("mobile");
  const links = await tops(page.locator(".area-view-links a"));
  assert.equal(new Set(links).size, 1);
  assert(
    await page
      .locator(".area-detail-page")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await button("View options").click();
  await shot("mobile-options");
  await page.keyboard.press("Escape");
  await view("Table");
  await shot("mobile-table");
  await view("Calendar");
  await shot("mobile-calendar");
  assert.deepEqual(errors, []);
  console.log("Area views passed");
} catch (error) {
  await shot("failure");
  console.error(page.url(), await page.locator("body").innerText());
  throw error;
} finally {
  await browser.close();
}
