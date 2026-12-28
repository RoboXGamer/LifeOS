import { omit, type ParentProps } from "solid-js";
import "./ui.css";

export type ButtonVariant = "primary" | "secondary" | "danger" | "quiet";

interface ButtonProps {
  variant?: ButtonVariant;
  size?: "default" | "compact";
  pending?: boolean;
  class?: string;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: (event: MouseEvent) => void;
  id?: string;
  title?: string;
  "aria-label"?: string;
  "aria-pressed"?: "true" | "false";
  "aria-expanded"?: "true" | "false";
  "aria-controls"?: string;
  "aria-keyshortcuts"?: string;
}

function Command(props: ParentProps<ButtonProps & { icon?: boolean }>) {
  const rest = omit(
    props,
    "variant",
    "class",
    "size",
    "type",
    "pending",
    "disabled",
    "icon",
    "children",
  );
  return (
    <button
      {...rest}
      type={props.type ?? "button"}
      class={[
        props.icon
          ? "ui-icon-btn"
          : ["ui-btn", `ui-btn--${props.variant ?? "secondary"}`],
        props.class,
      ]}
      data-size={props.size}
      disabled={props.disabled || props.pending}
      aria-busy={props.pending ? "true" : undefined}
    >
      {props.children}
    </button>
  );
}

export function Button(props: ParentProps<ButtonProps>) {
  return <Command {...props} />;
}

export function IconButton(
  props: ParentProps<
    Omit<ButtonProps, "variant" | "aria-label"> & { label: string }
  >,
) {
  const rest = omit(props, "label");
  return <Command {...rest} icon aria-label={props.label} />;
}
