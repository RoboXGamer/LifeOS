import { motionClock } from "./clock";
import { prefersReducedMotion } from "./policy";

interface MotionDebug {
  speed: (rate?: number) => number;
  reset: () => number;
  status: () => { speed: number; pendingTimers: number };
}
declare global {
  interface Window {
    lifeosMotion?: MotionDebug;
  }
}

/** Installed by the app environment only in development, removed on disposal. */
export function mountMotionDebug(retime: (rate: number) => void) {
  const originalRates = new Map<Animation, number>();
  const prune = () => {
    for (const animation of originalRates.keys())
      if (animation.playState === "finished" || animation.playState === "idle")
        originalRates.delete(animation);
  };
  const syncCSS = () => {
    prune();
    for (const animation of document.getAnimations()) {
      if (
        !(animation instanceof CSSAnimation) ||
        !animation.animationName.startsWith("lifeos-")
      )
        continue;
      if (!originalRates.has(animation))
        originalRates.set(animation, animation.playbackRate);
      animation.updatePlaybackRate(
        prefersReducedMotion() ? 1 : motionClock.speed,
      );
    }
  };
  const speed = (rate?: number) => {
    if (rate !== undefined) {
      motionClock.setSpeed(rate);
      retime(rate);
      syncCSS();
    }
    return motionClock.speed;
  };
  const api: MotionDebug = Object.freeze({
    speed,
    reset: () => speed(1),
    status: () => ({
      speed: motionClock.speed,
      pendingTimers: motionClock.pending,
    }),
  });
  window.lifeosMotion = api;
  document.addEventListener("animationstart", syncCSS, true);
  document.addEventListener("animationend", prune, true);
  document.addEventListener("animationcancel", prune, true);
  window.addEventListener("lifeos-motion-change", syncCSS);
  window.addEventListener("lifeos-motion-settle", syncCSS);
  syncCSS();
  return () => {
    document.removeEventListener("animationstart", syncCSS, true);
    document.removeEventListener("animationend", prune, true);
    document.removeEventListener("animationcancel", prune, true);
    window.removeEventListener("lifeos-motion-change", syncCSS);
    window.removeEventListener("lifeos-motion-settle", syncCSS);
    motionClock.setSpeed(1);
    retime(1);
    for (const [animation, rate] of originalRates)
      if (animation.playState !== "idle") animation.updatePlaybackRate(rate);
    originalRates.clear();
    if (window.lifeosMotion === api) delete window.lifeosMotion;
  };
}
