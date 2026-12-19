import { omit, type ParentProps } from "solid-js";
import "./ui.css";

export type ButtonVariant = "primary" | "secondary" | "danger";

interface ButtonBaseProps {
  variant?: ButtonVariant;
  class?: string;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: (event: MouseEvent) => void;
  id?: string;
  title?: string;
  "aria-label"?: string;
}

export function Button(props: ParentProps<ButtonBaseProps>) {
  const rest = omit(props, "variant", "class");
  return (
    <button
      {...rest}
      class={`ui-btn ui-btn--${props.variant ?? "secondary"} ${props.class ?? ""}`}
    >
      {props.children}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonBaseProps, "variant"> {
  label: string;
}

export function IconButton(props: ParentProps<IconButtonProps>) {
  const rest = omit(props, "label", "class");
  return (
    <button
      {...rest}
      class={`ui-icon-btn ${props.class ?? ""}`}
      aria-label={props.label}
    >
      {props.children}
    </button>
  );
}
