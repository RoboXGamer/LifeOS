import { TaskActions } from "./TaskActions";
import { ItemPriorityBadge, ItemStatusBadge } from "./ItemBadges";
import { TaskCompletion } from "./TaskCompletion";
import { For, Show } from "solid-js";
import type { Id } from "../../../convex/_generated/dataModel";
import { Icon } from "../../Icon";
import { useItems, type ItemView } from "./context";
import { dueDateLabel, itemIcon } from "./types";
import "./ItemRow.css";

type RowProps = {
  item: Pick<
    ItemView,
    | "_id"
    | "title"
    | "parentId"
    | "type"
    | "sharedCompletion"
    | "status"
    | "priority"
    | "amount"
    | "financialState"
    | "dueDate"
    | "tags"
  >;
  areaName?: string;
  childCount?: number;
  dateLabel?: string;
  compact?: boolean;
  onOpen: (itemId: Id<"items">) => void;
  onToggleTask?: (itemId: Id<"items">, done: boolean) => void;
};
export function ItemRow(props: RowProps & { item: ItemView }) {
  const items = useItems();
  return <ItemRowContent {...props} motionKey={items.key(props.item)} />;
}

export function ItemRowContent(props: RowProps & { motionKey?: string }) {
  const item = () => props.item;
  return (
    <article
      data-motion-key={props.motionKey}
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
        <TaskCompletion
          title={item().title}
          done={item().status === "Done"}
          disabled={item()._id.startsWith("temp-")}
          onToggle={(done) => props.onToggleTask?.(item()._id, done)}
          onAssignments={
            item().sharedCompletion ? () => props.onOpen(item()._id) : undefined
          }
        />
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
      <ItemPriorityBadge item={item()} />
      <ItemStatusBadge item={item()} />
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
      <TaskActions item={item()} />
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
