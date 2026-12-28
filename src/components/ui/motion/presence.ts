import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  untrack,
  type Accessor,
} from "solid-js";
import { animatePanelIn, animatePanelOut, type MotionHandle } from "./engine";
import { getMotionPolicy, prefersReducedMotion } from "./policy";
import { afterMotion } from "./clock";

/** Logical close is immediate. Only inert presentation survives the short exit. */
export function createPresence(
  open: Accessor<boolean>,
  direction: -1 | 1 = 1,
  duration: "exit" | "panel" = "exit",
) {
  const [present, setPresent] = createSignal(untrack(open));
  let element: HTMLElement | undefined;
  let animation: MotionHandle | undefined;
  let cancelTimer: (() => void) | undefined;
  let finishExit: (() => void) | undefined;
  let disposed = false;
  let generation = 0;
  const clear = (preserve = false) => {
    cancelTimer?.();
    cancelTimer = undefined;
    finishExit = undefined;
    if (preserve) animation?.interrupt();
    else animation?.cancel();
    animation = undefined;
  };
  const update = (value: boolean) => {
    const current = ++generation;
    const resuming = !!animation && untrack(present);
    clear(true);
    if (value) {
      setPresent(true);
      queueMicrotask(() => {
        if (disposed || current !== generation || !open()) return;
        animation = animatePanelIn(
          element,
          { x: direction * getMotionPolicy().distancePanel },
          resuming,
        );
      });
    } else if (untrack(present)) {
      const finish = () => {
        if (disposed || current !== generation || open()) return;
        cancelTimer?.();
        cancelTimer = undefined;
        finishExit = undefined;
        setPresent(false);
      };
      // The fallback also works in a background tab or when a tween is killed.
      finishExit = finish;
      cancelTimer = afterMotion(
        getMotionPolicy()[duration] * 1000 + 60,
        finish,
      );
      if (element)
        animation = animatePanelOut(element, finish, {
          x: direction * getMotionPolicy().distancePanel,
        });
      if (prefersReducedMotion() || document.hidden) finish();
    }
  };
  createEffect(open, update);
  onSettled(() => {
    const settle = () => finishExit?.();
    window.addEventListener("lifeos-motion-settle", settle);
    return () => {
      window.removeEventListener("lifeos-motion-settle", settle);
      disposed = true;
      generation++;
      clear();
    };
  });
  return {
    present,
    ref: (node: HTMLElement) => {
      element = node;
    },
    open,
  };
}

/** Keeps a Show payload until the associated visual exit has completed. */
export function createRetained<T>(
  value: Accessor<T | null | undefined | false>,
  duration: "exit" | "panel" = "exit",
) {
  const payload = createMemo(value);
  const open = createMemo(() => !!payload());
  const presence = createPresence(open, 1, duration);
  const retained = createMemo<T | undefined>(
    (previous) => payload() || (presence.present() ? previous : undefined),
  );
  return { value: retained, present: presence.present, open };
}
