import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { CustomEase } from "gsap/CustomEase";
import { getMotionPolicy, prefersReducedMotion } from "./policy";

/**
 * The only GSAP import/registration point. Components request named
 * presets from here — they never call raw engine APIs or hardcode
 * their own easing curves; all values come from tokens via policy.
 */
gsap.registerPlugin(Flip, CustomEase);

const easeCache = new Map<string, ReturnType<typeof CustomEase.create>>();

function easeFor(points: [number, number, number, number]) {
  const key = points.join(",");
  const cached = easeCache.get(key);
  if (cached) return cached;
  const [a, b, c, d] = points;
  const ease = CustomEase.create(
    `lifeos-${key.replace(/[^0-9a-z]/gi, "-")}`,
    `M0,0 C${a},${b} ${c},${d} 1,1`,
  );
  easeCache.set(key, ease);
  return ease;
}

function isVisible(element: Element): boolean {
  const html = element as HTMLElement;
  return html.offsetParent !== null || html.getClientRects().length > 0;
}

/**
 * Enter animation for a cohort of rows/cards: first five visible items
 * stagger (20ms step, 80ms cap), the rest enter together. Rows use
 * translation only (no scale) to keep text crisp; cards may opt into
 * the token scale. No-op under reduced motion.
 */
export function animateEnter(
  targets: Iterable<Element>,
  options?: { scale?: boolean },
) {
  if (prefersReducedMotion()) return;
  const policy = getMotionPolicy();
  const visible = [...targets].filter(isVisible);
  visible.forEach((element, index) => {
    const staggerIndex = Math.min(index, 4);
    const delay = Math.min(
      staggerIndex * policy.staggerStep,
      policy.staggerCap,
    );
    gsap.fromTo(
      element,
      {
        opacity: 0,
        y: policy.distanceEnter,
        ...(options?.scale ? { scale: policy.scaleEnter } : {}),
      },
      {
        opacity: 1,
        y: 0,
        ...(options?.scale ? { scale: 1 } : {}),
        duration: policy.enter,
        delay,
        ease: easeFor(policy.easeEnter),
        overwrite: "auto",
        clearProps: "transform,opacity",
      },
    );
  });
}

/** Panel entrance (slide + fade). No-op under reduced motion. */
export function animatePanelIn(
  element: Element | null | undefined,
  options?: { x?: number; y?: number },
) {
  if (!element || prefersReducedMotion()) return;
  const policy = getMotionPolicy();
  gsap.fromTo(
    element,
    {
      opacity: 0,
      x: options?.x ?? 0,
      y: options?.y ?? policy.distancePanel,
    },
    {
      opacity: 1,
      x: 0,
      y: 0,
      duration: policy.panel,
      ease: easeFor(policy.easeEnter),
      overwrite: "auto",
      clearProps: "transform,opacity",
    },
  );
}

/** Panel exit (short, decorative). Always settles via onDone. */
export function animatePanelOut(
  element: Element | null | undefined,
  onDone?: () => void,
  options?: { x?: number; y?: number },
) {
  if (!element || prefersReducedMotion()) {
    onDone?.();
    return;
  }
  const policy = getMotionPolicy();
  gsap.to(element, {
    opacity: 0,
    x: options?.x ?? 0,
    y: options?.y ?? -policy.distanceEnter,
    duration: policy.exit,
    ease: easeFor(policy.easeExit),
    overwrite: "auto",
    onComplete: () => {
      gsap.set(element, { clearProps: "transform,opacity" });
      onDone?.();
    },
  });
}

/** Scoped GSAP context for a component subtree; revert on cleanup. */
export function motionScope(
  scope: Element | null | undefined,
  func: () => void,
): () => void {
  const context = gsap.context(func, scope ?? undefined);
  return () => context.revert();
}

/**
 * FLIP helpers with the plan's mandatory settings: scale:true (no
 * width/height resizing) and prune:true (unchanged targets omitted),
 * so movement stays translation-only and text never stretches.
 */
export function captureFlip(targets: ArrayLike<Element>) {
  return Flip.getState(targets);
}

export function playFlip(state: Parameters<typeof Flip.from>[0]) {
  if (prefersReducedMotion()) return;
  const policy = getMotionPolicy();
  Flip.from(state, {
    scale: true,
    prune: true,
    duration: policy.move,
    ease: easeFor(policy.easeMove),
    absolute: false,
  });
}
