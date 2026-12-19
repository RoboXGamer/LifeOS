import { For, Show } from "solid-js";
import type { Id } from "../../../convex/_generated/dataModel";
import { Icon } from "../../Icon";
import { Badge } from "../../components/ui";
import { useItems, type ItemView } from "./context";
import {
  dueDateLabel,
  itemIcon,
  itemStatusLabel,
  priorityLabel,
} from "./types";
import "./ItemRow.css";

export function ItemRow(props: {
  item: ItemView;
  areaName?: string;
  childCount?: number;
  dateLabel?: string;
  compact?: boolean;
  onOpen: (itemId: Id<"items">) => void;
  onToggleTask?: (itemId: Id<"items">, done: boolean) => void;
}) {
  const items = useItems();
  const item = () => props.item;
  return (
    <article
      data-motion-key={items.key(props.item)}
      data-drag-item={props.item._id}
      draggable={
        props.item.parentId || props.item._id.startsWith("temp-")
          ? "false"
          : "true"
      }
      class={[
        "product-item-row",
        { done: item().status === "Done", compact: !!props.compact },
      ]}
    >
      <Show
        when={item().type === "Task" && props.onToggleTask}
        fallback={
          <span class="product-item-icon">
            <Icon name={itemIcon(item().type)} size={18} />
          </span>
        }
      >
        <button
          type="button"
          class="product-item-check"
          aria-label={
            item().sharedCompletion
              ? `Open assignments for ${item().title}`
              : `${item().status === "Done" ? "Reopen" : "Complete"} ${item().title}`
          }
          onClick={() => {
            if (item().sharedCompletion) props.onOpen(item()._id);
            else props.onToggleTask?.(item()._id, item().status !== "Done");
          }}
        >
          <Icon name="checkSquare" size={18} />
        </button>
      </Show>
      <button
        type="button"
        class="product-item-copy"
        onClick={() => props.onOpen(item()._id)}
      >
        <strong>{item().title}</strong>
        <span>
          <em>{item().type ?? "Unsorted"}</em>
          <Show when={props.areaName}> · {props.areaName}</Show>
          <Show when={dueDateLabel(item().dueDate)}>
            {(date) => <> · {date()}</>}
          </Show>
        </span>
      </button>
      <div class="product-item-tags">
        <For each={item().tags.slice(0, 2)}>{(tag) => <span>#{tag}</span>}</For>
      </div>
      <Show when={item().priority}>
        {(priority) => (
          <Badge
            tone={
              priority() === 1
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
      <Show when={item().type === "Task" && item().status}>
        {(status) => (
          <Badge
            class="row-status-badge"
            tone={
              status() === "Done"
                ? "success"
                : status() === "In Progress"
                  ? "brand"
                  : "neutral"
            }
          >
            {status()}
          </Badge>
        )}
      </Show>
      <Show when={item().type === "Expense" || item().type === "Income"}>
        <Badge
          class="row-status-badge"
          tone={
            item().financialState === "Spent" ||
            item().financialState === "Received"
              ? "success"
              : "neutral"
          }
        >
          {itemStatusLabel(item())}
        </Badge>
      </Show>
      <Show when={item().amount !== undefined}>
        <span class="product-amount">
          {new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(
            item().amount ?? 0,
          )}
        </span>
      </Show>
      <Show when={props.childCount}>
        <span class="product-child-count">{props.childCount} child</span>
      </Show>
      <Show when={props.dateLabel}>
        <time>{props.dateLabel}</time>
      </Show>
      <button
        type="button"
        class="product-item-open"
        aria-label={`Open ${item().title}`}
        onClick={() => props.onOpen(item()._id)}
      >
        <Icon name="chevronRight" size={16} />
      </button>
    </article>
  );
}
