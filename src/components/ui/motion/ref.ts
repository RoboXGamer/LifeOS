import { motionNow } from "./clock";
import { createEffect, createSignal } from "solid-js";
import { attachMotionSurface } from "./list";

/** Create in the component body. Ref callbacks only assign the internal node. */
export function createMotionRef() {
  const [node, setNode] = createSignal<HTMLElement | undefined>(undefined, {
    ownedWrite: true,
  });
  createEffect(node, (element) => {
    if (!element) return;
    return attachMotionSurface(element);
  });
  return (element: HTMLElement) => {
    element.dataset.motionEnteredAt = String(motionNow());
    setNode(element);
  };
}
