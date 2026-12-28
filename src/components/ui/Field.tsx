import { createEffect, createUniqueId, Show, type ParentProps } from "solid-js";
import "./ui.css";

export function Field(
  props: ParentProps<{
    label: string;
    hint?: string;
    error?: string | null;
    class?: string;
  }>,
) {
  const id = createUniqueId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  let label!: HTMLLabelElement;

  // The browser identifies the nested control, even for an input with a datalist.
  createEffect(
    () => ({ hint: props.hint, error: props.error }),
    ({ hint, error }) => {
      const control = label.control;
      if (!control) return;
      control.id ||= id;
      const ids = [hint && hintId, error && errorId].filter(Boolean).join(" ");
      if (ids) control.setAttribute("aria-describedby", ids);
      else control.removeAttribute("aria-describedby");
      if (error) control.setAttribute("aria-invalid", "true");
      else control.removeAttribute("aria-invalid");
    },
  );

  return (
    <div class={["ui-field", props.class]}>
      <label
        ref={(element) => {
          label = element;
        }}
      >
        <span>{props.label}</span>
        {props.children}
      </label>
      <Show when={props.hint}>
        <small id={hintId}>{props.hint}</small>
      </Show>
      <Show when={props.error}>
        <small id={errorId} role="alert">
          {props.error}
        </small>
      </Show>
    </div>
  );
}
