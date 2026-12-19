import { motionNow } from "./clock";
import { createEffect, createSignal, type Accessor } from "solid-js";
import { animateEnter } from "./engine";

/** Short feedback only. Errors and functional focus are immediate. */
export function createFeedbackRef() {
  const [node, setNode] = createSignal<HTMLElement | undefined>(undefined, {
    ownedWrite: true,
  });
  createEffect(node, (element) => {
    if (!element) return;
    const animation = animateEnter([element], {
      fadeOnly: true,
      stagger: false,
    });
    return () => animation?.cancel();
  });
  return (element: HTMLElement) => {
    setNode(element);
  };
}

/** One reveal for an explicit calendar/view switch, never data ticks. */
export function createRegionRef(key: Accessor<unknown>) {
  const [node, setNode] = createSignal<HTMLElement | undefined>(undefined, {
    ownedWrite: true,
  });
  createEffect(
    () => ({ node: node(), key: key() }),
    ({ node }) => {
      if (!node) return;
      node.dataset.motionEnteredAt = String(motionNow());
      const animation = animateEnter([node], {
        fadeOnly: true,
        stagger: false,
      });
      return () => animation?.cancel();
    },
  );
  return (element: HTMLElement) => {
    setNode(element);
  };
}
