import { Show, type ParentProps } from "solid-js";
import "./ui.css";

export function Notice(
  props: ParentProps<{
    tone?: "error" | "warning" | "success";
    ref?: (element: HTMLParagraphElement) => void;
    onDismiss?: () => void;
    class?: string;
  }>,
) {
  const tone = () => props.tone ?? "error";
  return (
    <p
      ref={props.ref}
      class={`ui-notice ui-notice--${tone()} ${props.class ?? ""}`}
      role={tone() === "error" ? "alert" : "status"}
    >
      <span class="ui-notice__body">
        <Show when={tone() === "warning"}>
          <span class="ui-notice__dot" />
        </Show>
        <span>{props.children}</span>
      </span>
      <Show when={props.onDismiss}>
        <button
          type="button"
          class="ui-notice__dismiss"
          onClick={() => props.onDismiss?.()}
        >
          Dismiss
        </button>
      </Show>
    </p>
  );
}
