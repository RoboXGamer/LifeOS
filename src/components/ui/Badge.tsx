import type { ParentProps } from "solid-js";
import "./ui.css";

export type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger";

export function Badge(
  props: ParentProps<{ tone?: BadgeTone; class?: string }>,
) {
  return (
    <span
      class={`ui-badge ui-badge--${props.tone ?? "neutral"} ${props.class ?? ""}`}
    >
      {props.children}
    </span>
  );
}
