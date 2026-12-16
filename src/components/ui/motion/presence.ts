import {
  createEffect,
  createSignal,
  onSettled,
  untrack,
  type Accessor,
} from "solid-js";
import { animatePanelIn, animatePanelOut, type MotionHandle } from "./engine";
import { getMotionPolicy, prefersReducedMotion } from "./policy";

/** Logical close is immediate. Only inert presentation survives the short exit. */
export function createPresence(open: Accessor<boolean>, direction: -1 | 1 = 1) {
  const [present, setPresent] = createSignal(untrack(open));
  let element: HTMLElement | undefined;
  let animation: MotionHandle | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let generation = 0;
  const clear = (preserve = false) => {
    clearTimeout(timer);
    if (preserve) animation?.interrupt();
    else animation?.cancel();
    animation = undefined;
  };
  const update = (value: boolean) => {
    const current = ++generation;
    const resuming = !!animation && present();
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
    } else if (present()) {
      const finish = () => {
        if (disposed || current !== generation || open()) return;
        clearTimeout(timer);
        setPresent(false);
      };
      // The fallback also works in a background tab or when a tween is killed.
      timer = setTimeout(finish, getMotionPolicy().exit * 1000 + 60);
      if (element)
        animation = animatePanelOut(element, finish, {
          x: direction * getMotionPolicy().distancePanel,
        });
      if (prefersReducedMotion()) finish();
    }
  };
  createEffect(open, update);
  onSettled(() => () => {
    disposed = true;
    generation++;
    clear();
  });
  return {
    present,
    ref: (node: HTMLElement) => {
      element = node;
    },
    open,
  };
}

/** Keeps a Show payload until the associated Kobalte exit has completed. */
export function createRetained<T>(
  value: Accessor<T | null | undefined | false>,
) {
  const [retained, setRetained] = createSignal<T | undefined>(
    () => untrack(value) || undefined,
  );
  const presence = createPresence(() => !!value());
  createEffect(value, (next) => {
    if (next) setRetained(() => next);
  });
  createEffect(presence.present, (shown) => {
    if (!shown) setRetained(undefined);
  });
  return { value: retained, present: presence.present, open: () => !!value() };
}
