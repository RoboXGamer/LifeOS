import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

// Run only against a disposable local Convex deployment.
const origin = process.env.LIFEOS_TEST_ORIGIN ?? "http://localhost:5173";
const local = (url) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
assert(local(new URL(origin)), "This test requires a local frontend.");
const browser = await chromium.launch({ channel: "chrome" });
const username = "account_" + randomUUID().slice(0, 8);
const renamed = username + "_new";
const email = username + "@example.com";
const password = randomUUID();
const errors = [];

async function openPage(narrow = false) {
  const page = await browser.newPage(
    narrow
      ? {
          viewport: { width: 320, height: 744 },
          hasTouch: true,
          isMobile: true,
        }
      : {},
  );
  await page.route(
    (url) => !local(url),
    (route) => route.abort(),
  );
  await page.routeWebSocket(
    (url) => !local(url),
    (socket) => socket.close(),
  );
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(15_000);
  return page;
}

const button = (page, name) => page.getByRole("button", { name, exact: true });

async function createArea(page, name) {
  await button(page, "Create a new Area").click();
  const input = page.getByLabel("New Area name");
  await input.fill(name);
  await input.press("Enter");
  await page
    .locator(".area-card-link:not([aria-disabled])")
    .filter({
      visible: true,
    })
    .and(page.getByRole("link", { name: "Open " + name, exact: true }))
    .waitFor();
}

async function workspaceData(page) {
  return page.evaluate(async () => {
    const { convex } = await import("/src/convex/client.ts");
    const { api } = await import("/convex/_generated/api.js");
    const state = await convex.query(api.workspaces.list, {});
    return Promise.all(
      state.workspaces
        .filter((workspace) => !workspace.shared)
        .map(async (workspace) => ({
          id: workspace.id,
          areas: (
            await convex.query(api.areas.list, { workspaceId: workspace.id })
          ).map((area) => area.name),
        })),
    );
  });
}

async function prepareSignIn(page, identifier, disposition, secret = password) {
  await page.goto(origin);
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Username or email").fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByLabel("Guest Workspaces").selectOption(disposition);
}

try {
  const page = await openPage();
  await page.goto(origin);
  await page.getByRole("link", { name: "Try Life OS", exact: true }).click();
  await createArea(page, "Kept through signup");
  await page.getByRole("link", { name: "Open Kept through signup" }).click();
  const checkIn = page.locator(".area-review");
  await checkIn.locator("summary").click();
  await checkIn.getByLabel("Check-in interval").selectOption("7");
  await checkIn
    .locator("summary")
    .filter({ hasText: "Next check-in" })
    .waitFor();
  await button(page, "Mark checked in").click();
  await checkIn.getByText(/Last check-in/).waitFor();
  await button(page, "Pause").click();
  await checkIn
    .locator("summary")
    .filter({ hasText: "Check-ins paused" })
    .waitFor();
  await page.goto(origin + "/app/areas");
  await page.getByText("Check-ins paused", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Open Kept through signup" }).click();
  await checkIn.locator("summary").click();
  await button(page, "Resume").click();
  await checkIn
    .locator("summary")
    .filter({ hasText: "Next check-in" })
    .waitFor();
  await checkIn.getByLabel("Check-in interval").selectOption("off");
  await checkIn
    .locator("summary")
    .filter({ hasText: "Set a check-in" })
    .waitFor();

  await page.goto(origin + "/app/login");
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  await page.getByRole("link", { name: "Open Kept through signup" }).waitFor();
  await page.goto(origin + "/app/login");
  const usernameInput = page.getByLabel(/Username · change/);
  await usernameInput.fill(renamed);
  await button(page, "Save username").click();
  await page.getByText(/Username saved/).waitFor();
  await page.getByText(`Your Life OS belongs to @${renamed}.`).waitFor();
  await usernameInput.fill(username);
  await button(page, "Save username").click();
  await page
    .getByRole("alert")
    .filter({ hasText: /can be changed again/ })
    .waitFor();
  await button(page, "Sign out").click();
  await page.waitForURL(origin + "/");
  await page.close();

  const importing = await openPage();
  await importing.goto(origin + "/app/areas");
  await createArea(importing, "Imported guest Area");
  await prepareSignIn(importing, renamed, "import");
  await button(importing, "Sign in and continue").click();
  await importing.waitForURL(origin + "/app/areas");
  await button(importing, "@" + renamed).waitFor();
  const imported = await workspaceData(importing);
  assert(imported.some(({ areas }) => areas.includes("Imported guest Area")));
  assert(imported.some(({ areas }) => areas.includes("Kept through signup")));
  await importing.close();

  const discarding = await openPage(true);
  await discarding.goto(origin + "/app/areas");
  await createArea(discarding, "Discarded guest Area");
  const [guest] = await workspaceData(discarding);
  await prepareSignIn(discarding, email, "discard", "wrong-password");
  const accept = (dialog) => dialog.accept();
  discarding.once("dialog", accept);
  await button(discarding, "Sign in and continue").click();
  await discarding.getByRole("alert").waitFor();
  assert((await workspaceData(discarding)).some(({ id }) => id === guest.id));
  await discarding.getByLabel("Password", { exact: true }).fill(password);
  discarding.once("dialog", (dialog) => dialog.dismiss());
  await button(discarding, "Sign in and continue").click();
  assert((await workspaceData(discarding)).some(({ id }) => id === guest.id));
  discarding.once("dialog", accept);
  await button(discarding, "Sign in and continue").click();
  await discarding.waitForURL(origin + "/app/areas");
  await button(discarding, "@" + renamed).waitFor();
  const remaining = await workspaceData(discarding);
  assert(!remaining.some(({ id }) => id === guest.id));
  assert(remaining.some(({ areas }) => areas.includes("Imported guest Area")));
  assert.deepEqual(errors, []);
  console.log(
    "Account and Area check-ins passed in desktop and narrow Chrome.",
  );
} finally {
  await browser.close();
}
