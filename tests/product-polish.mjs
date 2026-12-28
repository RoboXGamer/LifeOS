import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const narrow = process.argv.includes("--narrow");
const dir = `test-results/product-polish/${narrow ? "narrow" : "desktop"}`;
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: narrow ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  recordVideo: { dir },
});
const page = await context.newPage();
const local = (url) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
await page.route(
  (url) => !local(url),
  (route) => route.abort(),
);
await page.routeWebSocket(
  (url) => !local(url),
  (socket) => socket.close(),
);
await page.routeWebSocket(
  (url) => url.port === "3210",
  (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => setTimeout(() => socket.send(message), 450));
  },
);
page.setDefaultTimeout(20000);
const button = (name) => page.getByRole("button", { name, exact: true });
const errors = [];
page.on("pageerror", (error) => errors.push(error.stack || error.message));
try {
  await page.goto("http://localhost:5173/app");
  await button("Create a new Area").click();
  await page.getByLabel("New Area name").fill("Polish test");
  await page.getByLabel("New Area name").press("Enter");
  await page.getByRole("link", { name: "Open Polish test" }).click();
  await page.getByRole("link", { name: "Board", exact: true }).click();
  const input = page.locator(".personal-lanes input[name=title]").first();
  await input.waitFor();
  for (const title of ["Rapid one", "Rapid two", "Rapid three"]) {
    await input.fill(title);
    await input.press("Enter");
  }
  assert.equal(await input.inputValue(), "");
  for (const title of ["Rapid one", "Rapid two", "Rapid three"])
    await page.getByText(title, { exact: true }).first().waitFor();
  await page.waitForFunction(
    () =>
      document.querySelectorAll('.personal-lanes article[data-task^="temp-"]')
        .length === 0,
  );
  await page.screenshot({ path: `${dir}/board.png` });
  const geom = await page
    .locator(".personal-lanes")
    .evaluate((el) => ({ width: el.clientWidth, scrollWidth: el.scrollWidth }));
  if (narrow) assert(geom.scrollWidth > geom.width, JSON.stringify(geom));
  if (!narrow)
    await page.evaluate(() => {
      const main = document.querySelector("main.main");
      const dock = document.querySelector('.side-panel[data-side="right"]');
      const form = document.querySelector("#item-inspector");
      const frames = [];
      const sample = (time) => {
        const box = dock.getBoundingClientRect();
        const center = main.getBoundingClientRect();
        frames.push({
          time,
          width: box.width,
          gap: box.left - center.right,
          content: form.getBoundingClientRect().width,
          folded: dock.hasAttribute("data-folded"),
        });
        if (window.panelFrames) requestAnimationFrame(sample);
      };
      window.panelFrames = frames;
      requestAnimationFrame(sample);
    });
  await button("New item").click();
  const inspector = page.locator("#item-inspector");
  await inspector.getByPlaceholder("What needs your attention?").waitFor();
  const settled = () =>
    page.locator(".side-panel").evaluateAll(async (panels) => {
      await Promise.allSettled(
        panels.flatMap((p) =>
          p
            .getAnimations({ subtree: true })
            .filter((a) => a instanceof CSSTransition)
            .map((a) => a.finished),
        ),
      );
    });
  await settled();
  const boardWidth = () =>
    page.locator(".personal-lanes").evaluate((el) => el.clientWidth);
  if (narrow) {
    assert.equal(await boardWidth(), geom.width);
    assert.equal(await inspector.locator("..").getAttribute("role"), "dialog");
  } else {
    assert(
      (await boardWidth()) < geom.width,
      "The right dock must reserve space",
    );
    const main = await page.locator("main.main").boundingBox();
    assert(main.x + main.width <= (await inspector.boundingBox()).x);
  }
  const draft = page.getByPlaceholder("What needs your attention?");
  assert(
    await draft.evaluate((el) => el === document.activeElement),
    "New Item must focus Title",
  );
  await draft.fill("Protected draft");
  if (!narrow) {
    await page.screenshot({ path: `${dir}/both-panels.png` });
    const lanes = page.locator(".personal-lanes");
    assert(
      await lanes.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      "Default lanes should fit at 1440",
    );
    await button("Collapse inspector").click();
    await settled();
    await page.screenshot({ path: `${dir}/folded.png` });
    assert((await boardWidth()) > geom.width - 50);
    assert(await draft.evaluate((el) => !!el.closest("[inert]")));
    await button("Reopen inspector").click();
    await settled();
    const frames = await page.evaluate(() => {
      const frames = window.panelFrames;
      delete window.panelFrames;
      return frames;
    });
    writeFileSync(`${dir}/inspector-frames.json`, JSON.stringify(frames));
    assert(
      frames.length && frames.every((f) => f.gap >= 0),
      "Inspector overlapped main during slide",
    );
    assert.equal(
      new Set(frames.map((f) => f.content)).size,
      1,
      "Inspector fields resized while sliding",
    );
    assert.equal(await draft.inputValue(), "Protected draft");
    for (const width of [1060, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await settled();
      const main = await page.locator("main.main").boundingBox();
      const right = await inspector.boundingBox();
      const left = await page.locator("#inbox-panel").boundingBox();
      assert(left.x + left.width <= main.x && main.x + main.width <= right.x);
      assert.equal(left.y, right.y);
      assert.equal(left.height, right.height);
      assert(
        await inspector
          .locator("form")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "Form overflows at " + width,
      );
    }
    await button("Collapse inspector").click();
    await settled();
    await button("New item").click();
    await settled();
    await button("Collapse inspector").waitFor();
    assert.equal(await draft.inputValue(), "Protected draft");
    await button("Expand inspector").click();
    assert.equal(
      await inspector.locator("..").getAttribute("aria-modal"),
      "true",
    );
    assert((await inspector.boundingBox()).width > 700);
    await button("Dock inspector").click();
    await button("Collapse Inbox").click();
    await settled();
    await button("Inbox").click();
    await settled();
    assert.equal(await draft.inputValue(), "Protected draft");
  } else {
    await page.setViewportSize({ width: 320, height: 744 });
    await settled();
    assert(
      await inspector
        .locator("form")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    const submit = await button("Create Item").boundingBox();
    assert(
      submit.y + submit.height <= 744,
      "Mobile save action must stay visible",
    );
    await page.screenshot({ path: `${dir}/create-320.png` });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("Escape");
  assert.equal(await draft.inputValue(), "Protected draft");
  page.once("dialog", (dialog) => dialog.accept());
  await button("Close inspector").click();
  await draft.waitFor({ state: "hidden" });
  await page.reload();
  for (const title of ["Rapid one", "Rapid two", "Rapid three"]) {
    await page.getByText(title, { exact: true }).first().waitFor();
    assert.equal(await page.getByText(title, { exact: true }).count(), 1);
  }
  if (!narrow) {
    await page.getByText("Rapid one", { exact: true }).first().click();
    await page
      .locator(".item-inspector")
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    await draft.fill("Unsaved edit");
    await settled();
    await page.screenshot({ path: `${dir}/edit-docked.png` });
    await button("Collapse inspector").click();
    await settled();
    await button("Reopen inspector").click();
    await settled();
    assert.equal(await draft.inputValue(), "Unsaved edit");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByText("Rapid two", { exact: true }).first().click();
    assert.equal(await draft.inputValue(), "Unsaved edit");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByText("Rapid two", { exact: true }).first().click();
    await page
      .locator(".item-inspector")
      .getByText("Rapid two", { exact: true })
      .waitFor();
  }
  await page.goto("http://localhost:5173/app/tags");
  const menus = page.locator(".tag-pill__overflow");
  await menus.first().click();
  await page.getByRole("menuitem", { name: /Rename/ }).waitFor();
  assert.equal(await page.getByRole("menu").count(), 1);
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "hidden" });
  await page.waitForFunction(
    () =>
      document.activeElement === document.querySelector(".tag-pill__overflow"),
  );
  assert(await menus.first().evaluate((el) => document.activeElement === el));
  await button("Create a new Tag").click();
  await page.getByLabel("New Tag name").fill("Polish duplicate");
  await page.getByLabel("New Tag name").press("Enter");
  await page.getByText("Polish duplicate", { exact: true }).first().waitFor();
  for (let i = 0; i < 2; i++) {
    await button("Create a new Tag").click();
    await page.getByLabel("New Tag name").fill("Polish duplicate");
    await page.getByLabel("New Tag name").press("Enter");
    await page.locator(".failed-capture").nth(i).waitFor();
  }
  await button("Create a new Tag").click();
  await page.getByLabel("New Tag name").fill("Current draft");
  await page
    .locator(".failed-capture")
    .first()
    .getByRole("button", { name: "Retry" })
    .click();
  assert.equal(
    await page.getByLabel("New Tag name").inputValue(),
    "Current draft",
  );
  assert.equal(await page.locator(".failed-capture").count(), 2);
  await page.screenshot({ path: `${dir}/tags.png` });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ geom, errors }));
} finally {
  await context.close();
  await browser.close();
}
