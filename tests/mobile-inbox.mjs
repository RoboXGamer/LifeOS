import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({
  viewport: { width: 320, height: 744 },
  hasTouch: true,
  isMobile: true,
});
const external = (url) =>
  !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
await page.route(external, (route) => route.abort());
await page.routeWebSocket(external, (socket) => socket.close());
page.setDefaultTimeout(10000);
const button = (name) => page.getByRole("button", { name, exact: true });
try {
  await page.goto("http://localhost:5173/app");
  await button("Create a new Area").tap();
  const area = page.getByLabel("New Area name");
  await area.fill("Mobile");
  await area.press("Enter");
  await page.locator(".area-card-link:not([aria-disabled])").first().waitFor();
  assert(
    await page
      .locator(".nav-items")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await button("Inbox").tap();
  const input = page.getByLabel("Capture without organizing");
  await input.fill("Plan trip");
  await input.press("Enter");
  const picker = page.getByLabel("Move Plan trip to Area");
  await picker.selectOption({ label: "Mobile" });
  const editor = page.locator("#item-inspector");
  const field = (name) => editor.getByRole("combobox", { name, exact: true });
  await field("Type").waitFor();
  assert.equal(
    await field("Area").locator("option:checked").innerText(),
    "Mobile",
  );
  await field("Type").selectOption("Task");
  await field("Area").selectOption("");
  await editor.getByRole("button", { name: "Save changes" }).tap();
  await editor.locator("[data-edit-item]").waitFor();
  await button("Close inspector").tap();
  await button("Inbox").tap();
  await page
    .locator(".inbox-item")
    .filter({ hasText: "Task · ready" })
    .waitFor();
  await page.evaluate(async () => {
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    );
  });
  await page.screenshot({ path: "test-results/mobile-inbox.png" });
  await picker.selectOption({ label: "Mobile" });
  await picker.waitFor({ state: "hidden" });
  await button("Collapse Inbox").tap();
  await page.getByRole("link", { name: "Open Mobile" }).tap();
  await page.locator(".area-table-row").getByText("Plan trip").waitFor();
  await page.reload();
  await page.locator(".area-table-row").getByText("Plan trip").waitFor();
  console.log(
    "Mobile navigation, untyped editor and persisted typed move passed",
  );
} catch (error) {
  await page.screenshot({ path: "test-results/mobile-inbox-error.png" });
  throw error;
} finally {
  await browser.close();
}
