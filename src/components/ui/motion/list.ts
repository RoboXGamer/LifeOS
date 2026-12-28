import { afterMotion, motionNow } from "./clock";
import {
  animateEnter,
  captureFlip,
  playFlip,
  visibleElements,
  type MotionHandle,
} from "./engine";
import { getMotionPolicy, motionLimits, prefersReducedMotion } from "./policy";

let nextScope = 0;
const diagnostics: Array<{
  owner: string;
  rows: number;
  visible: number;
  survivors: number;
  snapshot: boolean;
  skipped: boolean;
}> = [];
export function listMotionDiagnostics() {
  return diagnostics.slice();
}
const owners = [
  ".areas-grid",
  ".inbox-list",
  ".tag-list",
  ".area-product-list",
  ".area-children",
  ".archive-list",
  ".workspace-list",
  ".ag-grid",
  ".agenda .ag-scroll > section",
  ".calendar-day-items",
  ".calendar-agenda",
  ".space-task-table",
  ".space-board > section",
  ".space-calendar-grid > section",
  ".space-people-list",
  ".space-task-table",
  ".space-board-column",
  ".space-day",
  ".space-notes",
  ".collab-card",
  ".space-surface",
  ".archive-section",
  ".calendar-month-day",
  ".calendar-week-day",
  ".calendar-agenda-group",
  ".workspace-directory",
  ".space-activity",
  ".space-comments",
  ".calendar-selected-list",
  ".calendar-overdue",
  ".week-calendar > section > div",
  ".calendar-agenda > section",
  ".space-files",
  ".space-people",
  ".space-goals",
  "[data-motion-list]",
].join(",");
const rowsSelector = [
  "[data-motion-key]",
  ".area-item",
  ".inbox-item",
  ".tag-pill",
  ".area-family",
  ".product-item-row",
  ".archive-item",
  ".ag-card",
  ".ag-line",
  ".space-task-row",
  ".space-board-task",
  ".space-note",
  ".space-event",
  ".space-person",
  ".space-comment",
  ".space-file",
  ".space-goal",
  ".space-activity-row",
  ".workspace-list > button",
  ".collab-list > *",
  ".space-list > *",
].join(",");

interface Position {
  element: HTMLElement;
  x: number;
  y: number;
  width: number;
  height: number;
  orientation: string;
}

/** Each controller belongs to one real list. Observers never watch the document. */
export function attachListMotion(
  root: HTMLElement,
  history = new Set<string>(),
  quietUntil: () => number = () => 0,
) {
  const scope = "motion-list-" + ++nextScope;
  const ids = new WeakMap<Element, string>();
  let nextId = 0;
  let snapshot: ReturnType<typeof captureFlip> | undefined;
  let previous = new Map<string, Position>();
  let frame = 0;
  let cooldown = 0;
  let scrollingUntil = 0;
  let disposed = false;
  let initial = true;
  let signature = "";
  const running = new Set<MotionHandle>();
  const key = (element: HTMLElement) => {
    if (!ids.has(element)) ids.set(element, scope + "/" + ++nextId);
    return element.dataset.motionKey ?? ids.get(element)!;
  };
  const cancel = () => {
    running.forEach((handle) => handle.cancel());
    running.clear();
  };
  const blocked = () =>
    prefersReducedMotion() ||
    document.hidden ||
    performance.now() < Math.max(cooldown, quietUntil()) ||
    !!root.closest("[inert]") ||
    !!root.querySelector('[draggable="true"]:active') ||
    (root.contains(document.activeElement) &&
      document.activeElement?.matches("input,textarea,[contenteditable=true]"));
  const refresh = () => {
    frame = 0;
    if (disposed || !root.isConnected) return;
    const all = [...root.querySelectorAll<HTMLElement>(rowsSelector)]
      .filter((el) => el.closest(owners) === root)
      .filter(
        (el) =>
          !el.parentElement?.closest(rowsSelector) ||
          el.parentElement.closest(rowsSelector)?.closest(owners) !== root,
      );
    const nowSignature = all.map((el) => key(el)).join("|");
    if (nowSignature === signature && previous.size) return;
    // A second structural commit during playback settles the old cohort.
    // Never replay a stale baseline or accumulate transforms on active rows.
    if (nowSignature !== signature && running.size) {
      cancel();
      snapshot = undefined;
    }
    const visible = visibleElements(all, root).slice(
      0,
      motionLimits.visibleRows,
    ) as HTMLElement[];
    const current = new Map<string, Position>();
    // One read phase, before any animation writes.
    for (const el of visible) {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      current.set(key(el), {
        element: el,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        orientation: style.rotate + "/" + style.scale + "/" + style.transform,
      });
    }
    const panel = root.closest<HTMLElement>("[data-motion-entered-at]");
    const parentEntering =
      initial &&
      panel &&
      motionNow() - Number(panel.dataset.motionEnteredAt) <
        getMotionPolicy().panel * 1000;
    const shouldSkip = blocked() || parentEntering || all.length > 500;
    // Inline Area creation replaces a visible folder in place. Replaying the
    // list entrance would briefly hide the folder the user just named.
    const entrants = visible.filter(
      (el) =>
        !history.has(key(el)) &&
        !el.matches(".area-inline-create") &&
        !el.matches(".tag-inline-create") &&
        !el.matches('.ag-line:has([data-motion-key*="temp-"])') &&
        !(root.closest(".agenda, .tag-list") && key(el).includes("temp-")) &&
        !(el.matches(".area-item") && key(el).includes("temp-")),
    );
    const survivors = visible.filter((el) => {
      const old = previous.get(key(el)),
        rect = current.get(key(el))!;
      return (
        old?.element === el &&
        Math.abs(old.width - rect.width) < 0.5 &&
        Math.abs(old.height - rect.height) < 0.5 &&
        old.orientation === rect.orientation &&
        Math.abs(old.x - rect.x) < innerWidth &&
        Math.abs(old.y - rect.y) < innerHeight
      );
    });
    if (import.meta.env.DEV) {
      diagnostics.push({
        owner: scope,
        rows: all.length,
        visible: visible.length,
        survivors: survivors.length,
        snapshot: !!snapshot,
        skipped: !!shouldSkip,
      });
      if (diagnostics.length > 30) diagnostics.shift();
    }
    let moveFromY: number | undefined;
    if (
      !shouldSkip &&
      snapshot &&
      nowSignature !== signature &&
      survivors.length
    ) {
      const motion = playFlip(snapshot, survivors);
      if (motion) {
        running.add(motion);
        // Slide a new capture in with the previous first row. A separate
        // fade from below would paint both titles in the same space.
        if (root.matches(".inbox-list") && entrants[0] === visible[0]) {
          const first = key(survivors[0]);
          moveFromY = previous.get(first)!.y - current.get(first)!.y;
        }
      }
    }
    const entering = shouldSkip
      ? entrants.filter(
          (el) =>
            key(el).includes("temp-") &&
            !prefersReducedMotion() &&
            !document.hidden &&
            !root.closest("[inert]") &&
            performance.now() >= scrollingUntil,
        )
      : entrants;
    if (entering.length) {
      const motion = animateEnter(entering, {
        moveFromY,
        stagger: initial && !entering.some((el) => key(el).includes("temp-")),
        scale: false,
      });
      if (motion) running.add(motion);
    }
    all.forEach((el) => history.add(key(el)));
    signature = nowSignature;
    previous = current;
    // Capture only after any active transforms have settled.
    const capture = () => {
      if (disposed || !root.isConnected) return;
      cancel();
      const nodes = visibleElements(all, root).slice(
        0,
        motionLimits.visibleRows,
      );
      nodes.forEach((el) =>
        el.setAttribute("data-flip-id", scope + "/" + key(el as HTMLElement)),
      );
      snapshot = captureFlip(nodes);
    };
    cancelCapture?.();
    const policy = getMotionPolicy();
    cancelCapture = afterMotion(
      Math.max(policy.move, policy.enter + policy.staggerCap) * 1000 + 30,
      capture,
    );
    if (all.length) initial = false;
  };
  let cancelCapture: (() => void) | undefined;
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(refresh);
  };
  const invalidate = (event?: Event) => {
    if (event?.type === "scroll")
      scrollingUntil = performance.now() + motionLimits.interactionCooldown;
    cooldown = performance.now() + motionLimits.interactionCooldown;
    snapshot = undefined;
    previous.clear();
    cancel();
    cancelCapture?.();
    schedule();
  };
  const changed = () => {
    signature = "";
    invalidate();
  };
  const observer = new MutationObserver(schedule);
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-motion-key"],
  });
  let width: number | undefined;
  const resize = new ResizeObserver((entries) => {
    const next = entries[0]?.contentRect.width;
    if (width !== undefined && next !== width) changed();
    width = next;
  });
  resize.observe(root);
  root.addEventListener("scroll", invalidate, true);
  root.addEventListener("input", invalidate, true);
  root.addEventListener("change", invalidate, true);
  root.addEventListener("dragstart", invalidate, true);
  root.addEventListener("dragend", invalidate, true);
  window.addEventListener("resize", changed);
  window.addEventListener("lifeos-motion-change", changed);
  schedule();
  return Object.assign(
    () => {
      disposed = true;
      cancelAnimationFrame(frame);
      cancelCapture?.();
      observer.disconnect();
      resize.disconnect();
      cancel();
      root.removeEventListener("scroll", invalidate, true);
      root.removeEventListener("input", invalidate, true);
      root.removeEventListener("change", invalidate, true);
      root.removeEventListener("dragstart", invalidate, true);
      root.removeEventListener("dragend", invalidate, true);
      window.removeEventListener("resize", changed);
      window.removeEventListener("lifeos-motion-change", changed);
    },
    { invalidate },
  );
}

/** Discovers list owners only inside a mounted route/panel/portal. */
export function attachMotionSurface(root: HTMLElement) {
  const lists = new Map<HTMLElement, ReturnType<typeof attachListMotion>>();
  const history = new Set<string>();
  let quietUntil = 0;
  let frame = 0;
  const scan = () => {
    frame = 0;
    for (const [el, dispose] of lists)
      if (!root.contains(el)) {
        dispose();
        lists.delete(el);
      }
    for (const el of root.querySelectorAll<HTMLElement>(owners)) {
      if (!lists.has(el))
        lists.set(
          el,
          attachListMotion(el, history, () => quietUntil),
        );
    }
  };
  const observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(scan);
  });
  observer.observe(root, { childList: true, subtree: true });
  const invalidate = (event: Event) => {
    // Typing in the fixed-height capture row leaves its sibling list in
    // place. Preserve its positions so existing items can slide on Enter.
    if (
      event.target instanceof HTMLInputElement &&
      event.target.id === "quick-capture"
    )
      return;
    quietUntil = performance.now() + motionLimits.interactionCooldown;
    lists.forEach((controller) => controller.invalidate(event));
  };
  root.addEventListener("scroll", invalidate, true);
  root.addEventListener("input", invalidate, true);
  root.addEventListener("change", invalidate, true);
  document.addEventListener("visibilitychange", invalidate);
  scan();
  return () => {
    root.removeEventListener("scroll", invalidate, true);
    root.removeEventListener("input", invalidate, true);
    root.removeEventListener("change", invalidate, true);
    document.removeEventListener("visibilitychange", invalidate);
    cancelAnimationFrame(frame);
    observer.disconnect();
    lists.forEach((dispose) => dispose());
    lists.clear();
  };
}
