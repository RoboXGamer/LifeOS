import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const dir = "test-results/workspace-controls";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
page.setDefaultTimeout(9000);
const external = (url) =>
  !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
await page.route(external, (route) => route.abort());
await page.routeWebSocket(external, (socket) => socket.close());
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const focusReturned = (selector) =>
  page.waitForFunction(
    (sel) => document.activeElement === document.querySelector(sel),
    selector,
  );
try {
  await page.goto("http://localhost:5173/app/tags");
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 780 });
    const trigger = page.locator(".workspace-trigger").first();
    await trigger.click();
    const panel = page.locator(".workspace-popover");
    await panel.waitFor();
    await panel.getByRole("button", { name: "New workspace" }).click();
    await panel.getByLabel("Workspace name").fill("Test workspace");
    await page.screenshot({ path: dir + "/workspace-" + width + ".png" });
    const box = await panel.boundingBox();
    assert(
      box.x >= 0 &&
        box.x + box.width <= width + 1 &&
        box.y >= 0 &&
        box.y + box.height <= 781,
      JSON.stringify(box),
    );
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });
    await focusReturned(".workspace-trigger");
    await page.locator(".tag-pill__overflow").first().click();
    await page.getByRole("menuitem", { name: /Rename/ }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("menu").waitFor({ state: "hidden" });
    await focusReturned(".tag-pill__overflow");
    console.log(width, "workspace and tag menus passed");
  }
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(errors, (await page.locator("body").innerText()).slice(0, 260));
  await page.screenshot({ path: dir + "/failure.png" });
  throw error;
} finally {
  await browser.close();
}
