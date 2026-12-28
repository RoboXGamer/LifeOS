import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const dir = "test-results/editor-agenda";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const remote = (url) =>
  !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
await page.route(remote, (route) => route.abort());
await page.routeWebSocket(remote, (socket) => socket.close());
page.setDefaultTimeout(9000);
const button = (name, parent = page) =>
  parent.getByRole("button", { name, exact: true });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await page.goto("http://localhost:5173/dev/components#live-inspector");
  const fixture = page
    .locator("#live-inspector .gallery-live-inspector")
    .first();
  await fixture.waitFor();
  for (const width of [320, 390, 768, 1100, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    assert(overflow <= 1, `Gallery overflows by ${overflow}px at ${width}px`);
  }
  await button("New local Item", fixture).click();
  const editor = fixture.locator("form.item-form");
  await button("Create Item", editor).click();
  await editor.getByRole("alert").waitFor();
  await editor.getByLabel("Title", { exact: true }).fill("Gallery test");
  await editor
    .getByRole("combobox", { name: "Area", exact: true })
    .selectOption("Work");
  await button("Create Item", editor).click();
  await editor.locator('select[aria-invalid="true"]').waitFor();
  for (const type of ["Task", "Note", "Event", "Income", "Expense"]) {
    await editor
      .getByRole("combobox", { name: "Type", exact: true })
      .selectOption(type);
    assert.equal(
      await editor.getByLabel("Amount", { exact: true }).count(),
      Number(["Income", "Expense"].includes(type)),
    );
    assert.equal(
      await editor
        .getByRole("combobox", { name: "Priority", exact: true })
        .count(),
      Number(type === "Task"),
    );
  }
  await editor.getByLabel("Amount", { exact: true }).fill("45.67");
  await button("Create Item", editor).click();
  await fixture.getByText("45.67").waitFor();
  console.log("Gallery editor passed");
  await page.goto("http://localhost:5173/app/agenda");
  const days = page.locator(".ag-scroll > section");
  await days.nth(6).waitFor();
  const initial = await days.evaluateAll((rows) => rows.map((el) => el.id));
  assert.equal(initial.length, 7);
  const today = page.locator('.agenda nav [aria-current="date"]');
  const index = await today.evaluate((el) =>
    Array.from(el.parentNode.children).indexOf(el),
  );
  await today.press(index === 6 ? "ArrowLeft" : "ArrowRight");
  await page.waitForFunction(() =>
    document.activeElement.matches(
      '.agenda nav [aria-pressed="true"]:not([aria-current])',
    ),
  );
  const selected = await page.locator(".ag-selected").getAttribute("id");
  await button("Add item for selected date").click();
  const form = page.locator("#item-inspector .item-form");
  const title = form.getByLabel("Title", { exact: true });
  assert.equal(
    await form.getByLabel("Due date", { exact: true }).inputValue(),
    selected.slice(7),
  );
  await title.fill("Agenda sample");
  await form
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption("Task");
  await button("Create Item", form).click();
  await form.waitFor({ state: "hidden" });
  const task = page
    .locator(".ag-selected")
    .getByRole("checkbox", { name: "Complete Agenda sample" });
  await task.click();
  await page.getByRole("checkbox", { name: "Reopen Agenda sample" }).waitFor();
  assert.equal(
    await page
      .locator(".ag-scroll")
      .getByText("Agenda sample", { exact: true })
      .count(),
    1,
  );
  await page.screenshot({ path: dir + "/agenda.png" });
  await button("Next week").click();
  await page.waitForFunction((id) => !document.getElementById(id), selected);
  await days.nth(6).waitFor();
  assert.equal(
    await page.locator(".ag-scroll").getByText("Agenda sample").count(),
    0,
  );
  await button("Previous week").click();
  await page.locator(".ag-selected").getByText("Agenda sample").waitFor();
  assert.deepEqual(
    await days.evaluateAll((rows) => rows.map((el) => el.id)),
    initial,
  );
  await button("Filters").click();
  await page.getByLabel("Hide completed").check();
  await button("Clear filters").click();
  await page.locator(".ag-selected").getByText("Agenda sample").waitFor();
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({ path: dir + "/agenda-" + width + ".png" });
    assert(
      await page
        .locator(".agenda")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      String(width),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Agenda selection, completion, filters, navigation and widths passed",
  );
} catch (error) {
  console.error(errors);
  await page.screenshot({ path: dir + "/failure.png" });
  throw error;
} finally {
  await browser.close();
}
