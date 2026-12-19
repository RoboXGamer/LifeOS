/**
 * Motion policy: reads the motion tokens from tokens.css once and
 * converts them for the GSAP engine. CSS remains the single source of
 * timing/easing values; components never hardcode their own curves.
 */
export interface MotionPolicy {
  /** durations in seconds */
  enter: number;
  panel: number;
  exit: number;
  move: number;
  feedback: number;
  /** cubic-bezier control points per token */
  easeEnter: [number, number, number, number];
  easeExit: [number, number, number, number];
  easeMove: [number, number, number, number];
  easeStandard: [number, number, number, number];
  distanceEnter: number;
  distancePanel: number;
  scaleEnter: number;
  staggerStep: number;
  staggerCap: number;
  loadingDelay: number;
}

const FALLBACKS: MotionPolicy = {
  enter: 0.22,
  panel: 0.26,
  exit: 0.12,
  move: 0.18,
  feedback: 0.12,
  easeEnter: [0.16, 1, 0.3, 1],
  easeExit: [0.4, 0, 1, 1],
  easeMove: [0.22, 1, 0.36, 1],
  easeStandard: [0.2, 0, 0, 1],
  distanceEnter: 8,
  distancePanel: 18,
  scaleEnter: 0.98,
  staggerStep: 0.02,
  staggerCap: 0.08,
  loadingDelay: 0.1,
};

function parseSeconds(value: string, fallback: number): number {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) && parsed >= 0
    ? value.trim().endsWith("ms")
      ? parsed / 1000
      : parsed
    : fallback;
}

function parseEase(
  value: string,
  fallback: [number, number, number, number],
): [number, number, number, number] {
  const match = value.match(
    /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/,
  );
  if (!match) return fallback;
  const nums = match.slice(1).map(Number);
  return nums.every(Number.isFinite)
    ? (nums as [number, number, number, number])
    : fallback;
}

function parsePx(value: string, fallback: number): number {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

let cached: MotionPolicy | null = null;

export function getMotionPolicy(): MotionPolicy {
  if (cached) return cached;
  if (typeof document === "undefined") return FALLBACKS;
  const styles = getComputedStyle(document.documentElement);
  const get = (name: string) => styles.getPropertyValue(name);
  cached = {
    enter: parseSeconds(get("--motion-duration-enter"), FALLBACKS.enter),
    panel: parseSeconds(get("--motion-duration-panel"), FALLBACKS.panel),
    exit: parseSeconds(get("--motion-duration-exit"), FALLBACKS.exit),
    move: parseSeconds(get("--motion-duration-move"), FALLBACKS.move),
    feedback: parseSeconds(
      get("--motion-duration-feedback"),
      FALLBACKS.feedback,
    ),
    easeEnter: parseEase(get("--motion-ease-enter"), FALLBACKS.easeEnter),
    easeExit: parseEase(get("--motion-ease-exit"), FALLBACKS.easeExit),
    easeMove: parseEase(get("--motion-ease-move"), FALLBACKS.easeMove),
    easeStandard: parseEase(
      get("--motion-ease-standard"),
      FALLBACKS.easeStandard,
    ),
    distanceEnter: parsePx(
      get("--motion-distance-enter"),
      FALLBACKS.distanceEnter,
    ),
    distancePanel: parsePx(
      get("--motion-distance-panel"),
      FALLBACKS.distancePanel,
    ),
    scaleEnter: parsePx(get("--motion-scale-enter"), FALLBACKS.scaleEnter),
    staggerStep: parseSeconds(
      get("--motion-stagger-step"),
      FALLBACKS.staggerStep,
    ),
    staggerCap: parseSeconds(get("--motion-stagger-cap"), FALLBACKS.staggerCap),
    loadingDelay: parseSeconds(
      get("--motion-loading-delay"),
      FALLBACKS.loadingDelay,
    ),
  };
  return cached;
}

/** Live check (not cached) so toggling the OS setting mid-session works. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (document.documentElement.dataset.motion === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}

export const motionLimits = {
  visibleRows: 30,
  staggerRows: 5,
  interactionCooldown: 180,
  identityTimeout: 250,
} as const;

/** Call after editing CSS tokens at runtime. No engine-specific settings in UI. */
export function refreshMotionPolicy() {
  cached = null;
  window.dispatchEvent(new Event("lifeos-motion-change"));
}

export function setMotionMode(mode: "normal" | "off") {
  document.documentElement.dataset.motion = mode;
  refreshMotionPolicy();
}
