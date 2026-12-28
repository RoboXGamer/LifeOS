import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const narrow = process.argv.includes("--narrow");
const reduced = process.argv.includes("--reduced");
const slow = process.argv.includes("--slow");
const viewport = narrow
  ? { width: 390, height: 844 }
  : { width: 1440, height: 900 };
mkdirSync("test-results", { recursive: true });
const dir = mkdtempSync(resolve("test-results", "capture-" + Date.now() + "-"));
console.log(dir);
const save = (file, data) => writeFileSync(resolve(dir, file), data);

// Keep visual frames and layout samples separate. Chromium only sends changed
// frames and can skip paints. A screenshot per rAF would stall the interaction.
function probe() {
  const box = (el) => {
    if (!el) return null;
    const { x, y, width, height } = el.getBoundingClientRect();
    return {
      x,
      y,
      width,
      height,
      opacity: Number(getComputedStyle(el).opacity),
    };
  };
  window.samples = [];
  window.phase = "ready";
  function sample() {
    const input = document.querySelector("#quick-capture");
    const area = document.querySelector(".area-inline-create input");
    window.samples.push({
      time: Date.now(),
      phase: window.phase,
      focus: document.activeElement?.getAttribute("aria-label"),
      capture: box(input.closest("form")),
      input: box(input),
      value: input.value,
      inbox: [...document.querySelectorAll(".inbox-list strong")].map((el) => ({
        name: el.textContent,
        ...box(el.closest("button")),
      })),
      areas: [...document.querySelectorAll(".areas-grid .area-item")].map(
        (el) => {
          const title = el.querySelector("input,h3");
          return {
            name: title.value ?? title.textContent,
            editing: title === area,
            ...box(el),
            title: box(title),
            deco: box(el.querySelector(".deco")),
          };
        },
      ),
    });
    window.sampling = requestAnimationFrame(sample);
  }
  sample();
}

async function record(page) {
  const session = await page.context().newCDPSession(page);
  const frames = [];
  await page.evaluate(probe);
  session.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    void session.send("Page.screencastFrameAck", { sessionId });
    frames.push({ time: Math.round(metadata.timestamp * 1000), data });
  });
  await session.send("Page.startScreencast", {
    format: "jpeg",
    quality: 92,
    everyNthFrame: 1,
  });
  return async () => {
    await session.send("Page.stopScreencast");
    const samples = await page.evaluate(() => {
      cancelAnimationFrame(window.sampling);
      return window.samples;
    });
    save("samples.json", JSON.stringify(samples));
    assert(frames.length > 1, "No recording received");
    const timeline = frames.map(({ time, data }, i) => {
      const file = String(i).padStart(4, "0") + ".jpg";
      save(file, Buffer.from(data, "base64"));
      const phase = samples.findLast((s) => s.time <= time)?.phase ?? "ready";
      return { file, phase, ms: time - frames[0].time };
    });
    save("frames.json", JSON.stringify(timeline, null, 2));
    save(
      "index.html",
      `<!doctype html><meta charset="utf-8"><title>Capture review</title>
    <style>body{font:16px system-ui;margin:16px;background:#161621;color:white}img{display:block;max-width:100%;max-height:80vh;margin:auto}input{width:100%;margin:16px 0}button{margin:4px;padding:5px}</style>
    <img alt="Recorded frame"><input aria-label="Frame" type="range" min="0" value="0" max="${frames.length - 1}"><output></output><div></div>
    <script>
    const frames=${JSON.stringify(timeline)}, slider=document.querySelector('input');
    function show(i){
      slider.value=i;
      const f=frames[slider.value];
      document.images[0].src=f.file;
      document.querySelector('output').textContent=f.file+" · "+f.phase+" · "+f.ms+" ms";
    }
    slider.oninput=()=>show(slider.value);
    document.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();show(+slider.value+(e.key==='ArrowLeft'?-1:1))}};
    frames.forEach((f,i)=>{if(f.phase!==frames[i-1]?.phase){const b=document.createElement('button');b.textContent=f.phase;b.onclick=()=>show(i);document.querySelector('div').append(b)}});
    show(0);
    </script>`,
    );
    save(
      "video.txt",
      timeline
        .map(({ file, ms }, i) => {
          const duration = Math.max(1, (timeline[i + 1]?.ms ?? ms + 500) - ms);
          return `file '${file}'\noption framerate 60\nduration ${duration / 1000}\n`;
        })
        .join("") + `file '${timeline.at(-1).file}'\noption framerate 60\n`,
    );
    execFileSync(
      "ffmpeg",
      [
        "-nostdin",
        "-loglevel",
        "error",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        "video.txt",
        "-vf",
        "fps=60",
        "-pix_fmt",
        "yuv420p",
        "-crf",
        "16",
        "-movflags",
        "+faststart",
        "capture.mp4",
      ],
      { cwd: dir },
    );
    console.log(
      frames.length,
      "recorded frames,",
      samples.length,
      "layout samples",
    );
    return samples;
  };
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  page.setDefaultTimeout(15000);
  const issues = [];
  page.on("pageerror", (error) => issues.push(error.message));
  // Only talk to local services, using a new anonymous browser context.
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
  if (slow)
    await page.routeWebSocket(
      (url) => url.port === "3210",
      (socket) => {
        const server = socket.connectToServer();
        server.onMessage((message) =>
          setTimeout(() => socket.send(message), 350),
        );
      },
    );
  const button = (name) => page.getByRole("button", { name, exact: true });
  const add = button("Create a new Area");
  const capture = page.getByRole("textbox", {
    name: "Capture without organizing",
  });
  const name = page.getByRole("textbox", { name: "New Area name" });
  const wait = (ms) => page.waitForTimeout(ms);
  const mark = (phase) =>
    page.evaluate((label) => (window.phase = label), phase);
  const shot = (label) =>
    page.screenshot({ path: resolve(dir, label + ".png") });
  const type = (value) => page.keyboard.type(value, { delay: 65 });
  async function ready() {
    await add.waitFor();
    if (narrow) await button("Inbox").click();
    await capture.waitFor();
    await wait(450);
  }
  await page.goto("http://localhost:5173/app");
  await ready();
  const stop = await record(page);
  let samples;
  try {
    await shot("00-idle");
    await mark("Inbox focus");
    // Click the visible plus at the center of the row, then type using
    // keyboard focus alone. Targeting the input could mask a broken hit area.
    await page.locator(".inbox-add").click();
    await wait(150);
    await shot("01-focus");
    for (const [i, title] of ["Buy milk", "Call Sam"].entries()) {
      await mark("Type " + title);
      await type(title);
      assert.equal(await capture.inputValue(), title);
      await shot("02-type-" + i);
      await mark("Save " + title);
      await page.keyboard.press("Enter");
      await page
        .locator(".inbox-list button:enabled")
        .filter({ hasText: title })
        .waitFor();
      await wait(400);
      assert.equal(await capture.inputValue(), "");
      assert(await capture.evaluate((el) => el === document.activeElement));
      await shot("03-saved-" + i);
    }
    if (narrow) {
      await mark("Close Inbox");
      await button("Collapse Inbox").click();
      await wait(400);
    }
    for (const [i, title] of ["Home", "Work", "Books"].entries()) {
      if (i === 2) {
        await mark("List view");
        await button("List view").click();
        await wait(400);
      }
      await mark("Open " + title);
      await add.click();
      await name.waitFor();
      await wait(220);
      await mark("Type " + title);
      await type(title);
      assert.equal(await name.inputValue(), title);
      await shot("04-draft-" + i);
      await mark("Save " + title);
      await page.keyboard.press("Enter");
      await page
        .locator(".area-card-link:not([aria-disabled])")
        .and(page.getByRole("link", { name: "Open " + title }))
        .waitFor();
      await wait(450);
      await shot("05-area-" + i);
    }
    await mark("Cancel");
    await add.click();
    await name.waitFor();
    await type("Draft");
    await page.keyboard.press("Escape");
    await add.waitFor();
    await wait(300);
    assert(
      await add.evaluate((el) => el === document.activeElement),
      "Escape should return focus to the plus",
    );
    if (slow && !narrow) {
      await mark("Switch during save");
      await capture.click();
      await type("Check mail");
      await page.keyboard.press("Enter");
      await add.click();
      await name.waitFor();
      await type("Another draft");
      await page
        .locator(".inbox-list button:enabled")
        .filter({ hasText: "Check mail" })
        .waitFor();
      assert.equal(
        await name.inputValue(),
        "Another draft",
        "Save stole focus from another field",
      );
      await page.keyboard.press("Escape");
    }
  } finally {
    samples = await stop();
  }
  checkMotion(samples, issues);
  await page.reload();
  await ready();
  const expected = ["Call Sam", "Buy milk"];
  if (slow && !narrow) expected.unshift("Check mail");
  assert.deepEqual(
    await page.locator(".inbox-list strong").allTextContents(),
    expected,
  );
  assert.deepEqual(await page.locator(".areas-grid h3").allTextContents(), [
    "Home",
    "Work",
    "Books",
  ]);
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}

function checkMotion(samples, issues) {
  const spread = (values) => Math.max(...values) - Math.min(...values);
  const inbox = samples.filter(
    (s) => s.phase === "Inbox focus" || / (Buy milk|Call Sam)$/.test(s.phase),
  );
  const metrics = {
    captureHeight: spread(inbox.map((s) => s.capture.height)),
    inputX: spread(inbox.map((s) => s.input.x)),
    inputY: spread(inbox.map((s) => s.input.y)),
  };
  for (const title of ["Buy milk", "Call Sam"]) {
    const rows = inbox.filter(
      (s) =>
        s.phase === "Save " + title &&
        s.inbox.some((row) => row.name === title),
    );
    if (
      !rows.length ||
      rows.some(
        (s) =>
          s.inbox[0].name !== title ||
          s.value ||
          s.focus !== "Capture without organizing",
      )
    )
      issues.push(
        title + " did not stay first with an empty, focused capture field",
      );
  }
  const pair = inbox.filter((s) => s.inbox.length === 2).map((s) => s.inbox);
  if (pair.some(([a, b]) => a.opacity > 0.1 && a.y + a.height > b.y + 1))
    issues.push("Inbox rows overlap during insertion");
  if (
    !reduced &&
    !pair.some(
      ([, b]) => b.y > pair.at(-1)[0].y + 1 && b.y < pair.at(-1)[1].y - 1,
    )
  )
    issues.push("Previous Inbox row jumped without sliding");
  for (const title of ["Home", "Work", "Books"]) {
    const draft = samples
      .findLast((s) => s.phase === "Type " + title)
      .areas.at(-1);
    const saved = samples
      .filter((s) => s.phase === "Save " + title)
      .map((s) => s.areas.filter((a) => a.name === title));
    if (saved.some((rows) => rows.length !== 1))
      issues.push(title + " missing or duplicated");
    const cards = saved.flat().filter((row) => !row.editing);
    assert(cards.length, title + " never appeared");
    metrics[title + " X"] = spread([draft, ...cards].map((a) => a.x));
    metrics[title + " fade"] = 1 - Math.min(...cards.map((a) => a.opacity));
    metrics[title + " icon panel height"] = spread(
      [draft, ...cards].map((a) => a.deco.height),
    );
    metrics[title + " text Y"] = spread(
      [draft, ...cards].map((a) => a.title.y + a.title.height / 2),
    );
  }
  console.table(metrics);
  save("metrics.json", JSON.stringify(metrics, null, 2));
  for (const [label, value] of Object.entries(metrics))
    if (value > (label.endsWith(" fade") ? 0.05 : 1))
      issues.push(label + " changed by " + value);
}
