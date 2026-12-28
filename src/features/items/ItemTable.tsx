import { TaskActions } from "./TaskActions";
import { ItemPriorityBadge, ItemStatusBadge } from "./ItemBadges";
import { TaskCompletion } from "./TaskCompletion";
import { Show, type ParentProps } from "solid-js";
import type { Id } from "../../../convex/_generated/dataModel";
import { Icon } from "../../Icon";
import { Badge } from "../../components/ui";
import { useItems, type ItemView } from "./context";
import { dueDateLabel, itemIcon } from "./types";
import "./ItemTable.css";

export function ItemTable(props: ParentProps<{ label: string }>) {
  return (
    <div class="item-table-shell" role="table" aria-label={props.label}>
      <ItemTableHeader />
      <div class="area-product-list" role="rowgroup">
        {props.children}
      </div>
    </div>
  );
}

export function ItemTableHeader() {
  return (
    <div role="row" class="area-table-head">
      <span role="columnheader">Title</span>
      <span role="columnheader" class="area-col-type">
        Type
      </span>
      <span role="columnheader" class="area-col-status">
        Status
      </span>
      <span role="columnheader" class="area-col-priority">
        Priority
      </span>
      <span role="columnheader" class="area-col-due">
        Due date
      </span>
      <span role="columnheader" class="area-col-tags">
        Tags
      </span>
    </div>
  );
}

export function ItemTableRow(props: {
  item: ItemView;
  childCount?: number;
  isChild?: boolean;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  onOpen: (itemId: Id<"items">) => void;
  onToggleTask: (itemId: Id<"items">, done: boolean) => void;
}) {
  const items = useItems();

  return (
    <div
      data-motion-key={items.key(props.item)}
      role="row"
      data-drag-item={props.item._id}
      draggable={
        props.item.parentId || props.item._id.startsWith("temp-")
          ? "false"
          : "true"
      }
      class={["area-table-row", { "is-child": !!props.isChild }]}
      onClick={() => {
        if (!props.item._id.startsWith("temp-")) props.onOpen(props.item._id);
      }}
    >
      <div role="cell" class="area-row-title">
        <Show when={props.isChild}>
          <span class="area-child-branch" aria-hidden="true" />
        </Show>
        <Show
          when={(props.childCount ?? 0) > 0}
          fallback={<span class="area-row-expand-spacer" />}
        >
          <span class="area-row-family">
            <button
              class="family-toggle"
              type="button"
              aria-label={`Toggle children for ${props.item.title}`}
              aria-expanded={props.expanded ? "true" : "false"}
              onClick={(event) => {
                event.stopPropagation();
                props.onToggleExpanded?.();
              }}
            >
              <Icon
                name={props.expanded ? "chevronDown" : "chevronRight"}
                size={13}
              />
            </button>
            <small>{props.childCount}</small>
          </span>
        </Show>
        <Show
          when={props.item.type === "Task"}
          fallback={
            <span class="area-row-icon">
              <Icon name={itemIcon(props.item.type)} size={14} />
            </span>
          }
        >
          <TaskCompletion
            title={props.item.title}
            done={props.item.status === "Done"}
            disabled={props.item._id.startsWith("temp-")}
            onToggle={(done) => props.onToggleTask(props.item._id, done)}
            onAssignments={
              props.item.sharedCompletion
                ? () => props.onOpen(props.item._id)
                : undefined
            }
          />
        </Show>
        <button
          type="button"
          class="area-row-title-copy"
          disabled={props.item._id.startsWith("temp-")}
        >
          <strong class={{ completed: props.item.status === "Done" }}>
            {props.item.title}
          </strong>
          <span class="area-row-mobile-meta">
            {props.item.type ?? "Item"}
            <Show when={dueDateLabel(props.item.dueDate)}>
              {(label) => <> · {label()}</>}
            </Show>
          </span>
        </button>
        <TaskActions item={props.item} />
      </div>
      <span role="cell" class="area-col-type">
        <Badge tone="neutral">{props.item.type ?? "Item"}</Badge>
      </span>
      <span role="cell" class="area-col-status">
        <ItemStatusBadge
          item={props.item}
          fallback={<span class="area-muted">—</span>}
        />
      </span>
      <span role="cell" class="area-col-priority">
        <ItemPriorityBadge
          item={props.item}
          fallback={<span class="area-muted">—</span>}
        />
      </span>
      <span role="cell" class="area-col-due area-date-cell">
        {dueDateLabel(props.item.dueDate) ?? "—"}
      </span>
      <span role="cell" class="area-col-tags area-row-tags">
        <Show
          when={props.item.tags.length > 0}
          fallback={<span class="area-muted">—</span>}
        >
          <span>{props.item.tags[0]}</span>
          <Show when={props.item.tags.length > 1}>
            <small>+{props.item.tags.length - 1}</small>
          </Show>
        </Show>
      </span>
    </div>
  );
}
