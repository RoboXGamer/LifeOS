import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { CustomEase } from "gsap/CustomEase";
import { getMotionPolicy, motionLimits, prefersReducedMotion } from "./policy";
import { motionClock, motionNow } from "./clock";
import { mountMotionDebug } from "./debug";

gsap.registerPlugin(Flip, CustomEase);
const eases = new Map<string, ReturnType<typeof CustomEase.create>>();
function ease(points: [number, number, number, number]) {
  const key = points.join(",");
  if (!eases.has(key)) eases.set(key, CustomEase.create("", points.join(",")));
  return eases.get(key)!;
}

export interface MotionHandle {
  finish: () => void;
  cancel: () => void;
  interrupt: () => void;
}
const active = new Set<MotionHandle & { retime: (rate: number) => void }>();
export function settleMotion() {
  for (const handle of [...active]) handle.finish();
  window.dispatchEvent(new Event("lifeos-motion-settle"));
}

/** Read-only diagnostics used by browser regression and performance checks. */
export function motionDiagnostics() {
  return {
    active: active.size,
    tweens: gsap.globalTimeline.getChildren(true, true, false).map((tween) => ({
      properties: Object.keys(tween.vars),
      active: tween.isActive(),
    })),
  };
}

/** One media scope per mounted app, never one listener per row. */
export function mountMotionEnvironment() {
  const disposeDebug = import.meta.env.DEV
    ? mountMotionDebug((rate) =>
        active.forEach((handle) => handle.retime(rate)),
      )
    : undefined;
  const media = gsap.matchMedia();
  media.add(
    {
      reduce: "(prefers-reduced-motion: reduce)",
      desktop: "(min-width: 681px)",
      all: "all",
    },
    () => {
      if (prefersReducedMotion()) settleMotion();
      return () => settleMotion();
    },
  );
  const changed = () => settleMotion();
  document.addEventListener("visibilitychange", changed);
  window.addEventListener("lifeos-motion-change", changed);
  return () => {
    media.revert();
    settleMotion();
    disposeDebug?.();
    document.removeEventListener("visibilitychange", changed);
    window.removeEventListener("lifeos-motion-change", changed);
  };
}

function owned(
  targets: Element[],
  build: (done: () => void) => gsap.core.Animation,
  done?: () => void,
): MotionHandle {
  let animation: gsap.core.Animation | undefined;
  let ended = false;
  const context = gsap.context(() => {});
  const clear = () => {
    gsap.set(targets, { clearProps: "transform,opacity" });
  };
  const finish = () => {
    if (ended) return;
    ended = true;
    animation?.kill();
    clear();
    active.delete(handle);
    done?.();
  };
  const handle: MotionHandle & { retime: (rate: number) => void } = {
    retime: (rate) => {
      animation?.timeScale(rate);
    },
    finish,
    interrupt() {
      if (ended) return;
      ended = true;
      animation?.kill();
      active.delete(handle);
    },
    cancel() {
      if (ended) return;
      ended = true;
      animation?.kill();
      context.revert();
      clear();
      active.delete(handle);
    },
  };
  active.add(handle);
  context.add(() => {
    animation = build(finish);
  });
  if (!ended) animation?.timeScale(motionClock.speed);
  if (prefersReducedMotion() || document.hidden) finish();
  return handle;
}

/** In-viewport work only, bounded to one cohort. No scale on text rows. */
export function visibleElements(
  targets: Iterable<Element>,
  root?: Element,
): Element[] {
  const clip = { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
  let ancestor = root;
  while (ancestor) {
    const style = getComputedStyle(ancestor);
    if (
      ancestor === root ||
      /(auto|scroll|hidden|clip)/.test(
        style.overflow + style.overflowY + style.overflowX,
      )
    ) {
      const rect = ancestor.getBoundingClientRect();
      clip.top = Math.max(clip.top, rect.top);
      clip.bottom = Math.min(clip.bottom, rect.bottom);
      clip.left = Math.max(clip.left, rect.left);
      clip.right = Math.min(clip.right, rect.right);
    }
    ancestor = ancestor.parentElement ?? undefined;
  }
  return [...targets].filter((el) => {
    if (!el.isConnected || el.closest("[inert], [hidden]")) return false;
    const r = el.getBoundingClientRect();
    return (
      r.width > 0 &&
      r.height > 0 &&
      r.bottom > clip.top &&
      r.top < clip.bottom &&
      r.right > clip.left &&
      r.left < clip.right
    );
  });
}
export function animateEnter(
  targets: Iterable<Element>,
  options?: {
    scale?: boolean;
    stagger?: boolean;
    fadeOnly?: boolean;
    moveFromY?: number;
  },
) {
  if (prefersReducedMotion() || document.hidden) return;
  const rows = visibleElements(targets).slice(0, motionLimits.visibleRows);
  if (!rows.length) return;
  const p = getMotionPolicy();
  const moving = options?.moveFromY !== undefined;
  return owned(rows, (done) => {
    const timeline = gsap.timeline({ onComplete: done });
    rows.forEach((row, i) => {
      timeline.fromTo(
        row,
        {
          opacity: 0,
          y: options?.moveFromY ?? (options?.fadeOnly ? 0 : p.distanceEnter),
          ...(options?.scale ? { scale: p.scaleEnter } : {}),
        },
        {
          opacity: 1,
          y: 0,
          ...(options?.scale ? { scale: 1 } : {}),
          duration: moving ? p.move : options?.fadeOnly ? p.feedback : p.enter,
          ease: ease(moving ? p.easeMove : p.easeEnter),
          overwrite: "auto",
        },
        options?.stagger === false
          ? 0
          : Math.min(
              Math.min(i, motionLimits.staggerRows - 1) * p.staggerStep,
              p.staggerCap,
            ),
      );
    });
    return timeline;
  });
}
export function animatePanelIn(
  element: Element | null | undefined,
  options?: { x?: number; y?: number },
  resume = false,
) {
  if (!element || prefersReducedMotion() || document.hidden) return;
  (element as HTMLElement).dataset.motionEnteredAt = String(motionNow());
  const p = getMotionPolicy();
  return owned([element], (done) =>
    resume
      ? gsap.to(element, {
          opacity: 1,
          x: 0,
          y: 0,
          duration: p.panel,
          ease: ease(p.easeEnter),
          overwrite: "auto",
          onComplete: done,
        })
      : gsap.fromTo(
          element,
          { opacity: 0, x: options?.x ?? p.distancePanel, y: options?.y ?? 0 },
          {
            opacity: 1,
            x: 0,
            y: 0,
            duration: p.panel,
            ease: ease(p.easeEnter),
            overwrite: "auto",
            onComplete: done,
          },
        ),
  );
}
export function animatePanelOut(
  element: Element | null | undefined,
  done?: () => void,
  options?: { x?: number; y?: number },
) {
  if (!element || prefersReducedMotion() || document.hidden) {
    done?.();
    return;
  }
  const p = getMotionPolicy();
  return owned(
    [element],
    (complete) =>
      gsap.to(element, {
        opacity: 0,
        x: options?.x ?? p.distancePanel,
        y: options?.y ?? 0,
        duration: p.exit,
        ease: ease(p.easeExit),
        overwrite: "auto",
        onComplete: complete,
      }),
    done,
  );
}
export function motionScope(
  scope: Element | null | undefined,
  func: () => void,
) {
  const context = gsap.context(func, scope ?? undefined);
  return () => context.revert();
}
export function captureFlip(targets: ArrayLike<Element>) {
  return Flip.getState(targets);
}
export function playFlip(
  state: Parameters<typeof Flip.from>[0],
  targets?: Element[],
) {
  if (prefersReducedMotion() || document.hidden) return;
  const p = getMotionPolicy();
  const rows = targets ?? (state as { targets: Element[] }).targets;
  if (!rows.length) return;
  return owned(rows, (done) =>
    Flip.from(state, {
      targets: rows,
      scale: true,
      prune: true,
      absolute: false,
      duration: p.move,
      ease: ease(p.easeMove),
      onComplete: done,
    }),
  );
}
