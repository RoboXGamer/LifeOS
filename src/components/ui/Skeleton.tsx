import { For } from "solid-js";
import "./motion/motion.css";
import "./ui.css";

export type SkeletonVariant = "card" | "row" | "text" | "panel";

/**
 * Decorative loading shapes. The region announces loading once via
 * aria-busy/label; the bars themselves are aria-hidden and unfocusable.
 * Pulse animates opacity only (no paint-heavy property animation).
 */
export function Skeleton(props: {
  variant?: SkeletonVariant;
  count?: number;
  class?: string;
  label?: string;
  decorative?: boolean;
}) {
  return (
    <div
      class={`ui-skeleton-region ${props.class ?? ""}`}
      role={props.decorative ? undefined : "status"}
      aria-label={props.decorative ? undefined : (props.label ?? "Loading")}
      aria-busy={props.decorative ? undefined : "true"}
      aria-hidden={props.decorative ? "true" : undefined}
    >
      <For each={Array.from({ length: props.count ?? 1 })}>
        {() => (
          <div
            class={`ui-skeleton ui-skeleton--${props.variant ?? "card"}`}
            aria-hidden="true"
          />
        )}
      </For>
    </div>
  );
}
