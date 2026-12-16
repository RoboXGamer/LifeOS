import {
  Show,
  createEffect,
  createSignal,
  onCleanup,
  type Element as SolidElement,
  type ParentProps,
} from "solid-js";
import { getMotionPolicy } from "./motion/policy";

/**
 * Shows `fallback` only after a short visibility delay (token
 * --motion-loading-delay, default 100ms) so fast loads never flash a
 * skeleton, while the reserved geometry stays in place. Content
 * replaces the fallback immediately when `ready` flips — no minimum
 * display duration.
 */
export function LoadingRegion(
  props: ParentProps<{
    ready: boolean;
    fallback: SolidElement;
    label?: string;
    class?: string;
  }>,
) {
  const [showFallback, setShowFallback] = createSignal(false);
  createEffect(
    () => props.ready,
    (ready) => {
      if (ready) {
        setShowFallback(false);
        return;
      }
      const timer = setTimeout(
        () => setShowFallback(true),
        getMotionPolicy().loadingDelay * 1000,
      );
      onCleanup(() => clearTimeout(timer));
    },
  );
  return (
    <Show
      when={props.ready}
      fallback={
        <div
          class={props.class}
          role="status"
          aria-label={props.label ?? "Loading"}
          aria-busy="true"
          style={{ visibility: showFallback() ? "visible" : "hidden" }}
        >
          {props.fallback}
        </div>
      }
    >
      {props.children}
    </Show>
  );
}
