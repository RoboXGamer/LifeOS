import * as Menu from "@kobalte/core/dropdown-menu";
import { For, Show } from "solid-js";
import { Icon, type IconName } from "../../Icon";
import "./ActionMenu.css";

export interface MenuAction {
  label: string;
  icon?: IconName;
  disabled?: boolean;
  reason?: string;
  danger?: boolean;
  onSelect: () => void;
}

export function ActionMenu(props: {
  label: string;
  triggerClass?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerText?: string;
  disabled?: boolean;
  actions: readonly MenuAction[];
}) {
  return (
    <Menu.Root
      open={props.open}
      onOpenChange={props.onOpenChange}
      placement="bottom-end"
      gutter={6}
    >
      <Menu.Trigger
        onClick={(event) => event.stopPropagation()}
        class={
          props.triggerClass ??
          (props.triggerText ? "ui-btn ui-btn--secondary" : "ui-icon-btn")
        }
        aria-label={props.label}
        title={props.label}
        disabled={props.disabled}
      >
        {props.triggerText}
        <Icon name={props.triggerText ? "chevronDown" : "more"} size={16} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          onClick={(event) => event.stopPropagation()}
          class="action-menu"
          aria-label={props.label}
        >
          <For each={props.actions}>
            {(action) => (
              <Menu.Item
                class="action-menu-option"
                data-danger={action.danger}
                disabled={action.disabled}
                onSelect={action.onSelect}
              >
                <Show when={action.icon}>
                  {(name) => <Icon name={name()} size={16} />}
                </Show>
                <span>
                  {action.label}
                  <Show when={action.disabled && action.reason}>
                    <small>{action.reason}</small>
                  </Show>
                </span>
              </Menu.Item>
            )}
          </For>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
