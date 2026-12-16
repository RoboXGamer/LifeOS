import { Show, type ParentProps } from "solid-js";
import "./ui.css";

export function Field(
  props: ParentProps<{ label: string; hint?: string; class?: string }>,
) {
  return (
    <label class={`ui-field ${props.class ?? ""}`}>
      <span>{props.label}</span>
      {props.children}
      <Show when={props.hint}>
        <small>{props.hint}</small>
      </Show>
    </label>
  );
}
