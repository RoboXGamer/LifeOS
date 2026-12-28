import { Show, type Element } from "solid-js";
import { Badge } from "../../components/ui";
import type { ItemView } from "./context";
import { itemStatusLabel, priorityLabel } from "./types";

type BadgeProps = {
  item: Pick<ItemView, "type" | "status" | "financialState" | "priority">;
  fallback?: Element;
};

export function ItemStatusBadge(props: BadgeProps) {
  return (
    <Show when={itemStatusLabel(props.item)} fallback={props.fallback}>
      {(label) => (
        <Badge
          class="row-status-badge"
          tone={
            ["Done", "Spent", "Received"].includes(label())
              ? "success"
              : label() === "In Progress"
                ? "brand"
                : "neutral"
          }
        >
          {label() === "Todo" ? "To do" : label()}
        </Badge>
      )}
    </Show>
  );
}

export function ItemPriorityBadge(props: BadgeProps) {
  return (
    <Show when={props.item.priority} fallback={props.fallback}>
      {(priority) => (
        <Badge
          tone={
            props.item.status === "Done"
              ? "neutral"
              : priority() === 1
                ? "danger"
                : priority() === 2
                  ? "warning"
                  : "success"
          }
        >
          {priorityLabel(priority())}
        </Badge>
      )}
    </Show>
  );
}
