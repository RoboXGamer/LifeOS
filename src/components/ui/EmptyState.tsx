import { Show, type ParentProps } from "solid-js";
import { Icon, type IconName } from "../../Icon";
import "./ui.css";

export function EmptyState(
  props: ParentProps<{
    icon: IconName;
    title: string;
    text?: string;
    class?: string;
  }>,
) {
  return (
    <div class={`ui-empty ${props.class ?? ""}`}>
      <span class="ui-empty__icon">
        <Icon name={props.icon} size={24} />
      </span>
      <h3>{props.title}</h3>
      <Show when={props.text}>{(text) => <p>{text()}</p>}</Show>
      {props.children}
    </div>
  );
}
