import { TaskActions } from "../features/items/TaskActions";
import { createMemo, createSignal, For, Show, type Accessor } from "solid-js";
import type { Id } from "../../convex/_generated/dataModel";
import { useItems, type ItemView } from "../features/items/context";
import { itemInput } from "../features/items/board";
import {
  priorityLabel,
  dueDateLabel,
  itemIcon,
  itemStatusLabel,
} from "../features/items/types";
import { useItemPanelRoute } from "../features/items/routing";
import "./AreaBoard.css";
import { defaults, laneOf } from "../../convex/lib/board";
import { api } from "../../convex/_generated/api";
import { createMutation, userError } from "../convex";
import { AreaPopover, preference } from "./AreaControls";
import { Button, Field, Modal } from "../components/ui";
import { LaneEditor } from "./LaneEditor";
import { Icon } from "../Icon";
import { useWorkspaces } from "../features/workspaces/context";
import {
  createFailedCaptures,
  FailedCaptures,
} from "../components/ui/failedCaptures";
import type { ItemInput } from "../features/items/context";

function BoardFamily(props: { item: ItemView }) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const parent = () => items.itemById(props.item.parentId ?? undefined);
  const children = () => items.childrenOf(props.item._id);
  return (
    <div class="board-family" onDragStart={(event) => event.stopPropagation()}>
      <Show when={props.item.parentId}>
        <Show
          when={parent()}
          fallback={<span>Child item · parent unavailable</span>}
        >
          {(row) => (
            <button
              type="button"
              class="board-parent-link"
              onClick={() => panel.openItem(row()._id)}
            >
              ↳ {row().title}
            </button>
          )}
        </Show>
      </Show>
      <Show when={children().length > 0}>
        <details>
          <summary>
            {children().length}{" "}
            {children().length === 1 ? "child Item" : "child Items"}
          </summary>
          <For each={children()} keyed={items.key}>
            {(child) => (
              <button type="button" onClick={() => panel.openItem(child()._id)}>
                {child().title} · {child().type ?? "Item"}
                {child().type === "Task"
                  ? ` · ${child().status ?? "Todo"}`
                  : ""}
              </button>
            )}
          </For>
        </details>
      </Show>
    </div>
  );
}

export function createBoardOptions(area: Accessor<Id<"areas">>) {
  const items = useItems();
  const board = () =>
    items.areas().find((entry) => entry._id === area())?.board;
  const columns = () => board()?.lanes ?? defaults;
  return {
    area,
    board,
    columns,
    density: preference(area, "density", ["Comfortable", "Compact"]),
    grouped: preference(area, "grouped", ["Columns", "Grouped list"]),
    collapse: preference(area, "collapse", ["Expanded", "Collapsed"]),
    fields: preference(area, "fields", ["Details", "Titles only"]),
    groupBy: preference(area, "swim", ["None", "Priority", "Tag"]),
    backlog: preference(area, "backlog", ["Show", "Hide"]),
  };
}
type Options = ReturnType<typeof createBoardOptions>;

export function BoardOptions(props: { options: Options }) {
  const [open, setOpen] = createSignal(false);
  const [editing, setEditing] = createSignal(false);
  const {
    area,
    board,
    columns,
    grouped,
    groupBy,
    density,
    fields,
    collapse,
    backlog,
  } = props.options;
  return (
    <>
      <AreaPopover label="View options" open={open()} onOpenChange={setOpen}>
        <Field label="Lane layout">
          <select
            class="ui-input"
            value={grouped[0]()}
            onChange={(e) => grouped[1](e.currentTarget.value)}
          >
            <option>Columns</option>
            <option>Grouped list</option>
          </select>
        </Field>
        <Field label="Swimlanes">
          <select
            class="ui-input"
            value={groupBy[0]()}
            onChange={(e) => groupBy[1](e.currentTarget.value)}
          >
            <option value="None">No swimlanes</option>
            <option>Priority</option>
            <option value="Tag">First tag</option>
          </select>
        </Field>
        <Field label="Card density">
          <select
            class="ui-input"
            value={density[0]()}
            onChange={(e) => density[1](e.currentTarget.value)}
          >
            <option>Comfortable</option>
            <option>Compact</option>
          </select>
        </Field>
        <Field label="Card fields">
          <select
            class="ui-input"
            value={fields[0]()}
            onChange={(e) => fields[1](e.currentTarget.value)}
          >
            <option>Details</option>
            <option>Titles only</option>
          </select>
        </Field>
        <label>
          <input
            type="checkbox"
            checked={collapse[0]() === "Collapsed"}
            onChange={(e) =>
              collapse[1](e.currentTarget.checked ? "Collapsed" : "Expanded")
            }
          />{" "}
          Collapse completed lanes
        </label>
        <Show when={columns().some((l) => l.id === "lane-backlog1")}>
          <label>
            <input
              type="checkbox"
              checked={backlog[0]() === "Hide"}
              onChange={(e) =>
                backlog[1](e.currentTarget.checked ? "Hide" : "Show")
              }
            />{" "}
            Hide Backlog on this device
          </label>
        </Show>
        <Button
          onClick={() => {
            setOpen(false);
            setEditing(true);
          }}
        >
          Manage lanes
        </Button>
      </AreaPopover>
      <Show when={editing()}>
        <LaneEditor
          areaId={area()}
          lanes={columns()}
          revision={board()?.revision ?? 0}
          close={() => setEditing(false)}
        />
      </Show>
    </>
  );
}

export function AreaBoard(props: {
  options: Options;
  rows: ItemView[];
  tags: string[];
  priority: string;
  tag: string;
  days: string;
  clearQuery: () => void;
}) {
  const items = useItems();
  const workspaces = useWorkspaces();
  const workspaceId = () => workspaces.state.activeWorkspaceId ?? "";
  const failures = createFailedCaptures<ItemInput>(workspaceId, "board");
  const panel = useItemPanelRoute();
  const {
    area,
    board,
    columns,
    density: [density],
    grouped: [grouped],
    collapse: [collapse],
    fields: [fields],
    groupBy: [groupBy],
    backlog: [backlog],
  } = props.options;
  const [drag, setDrag] = createSignal<string>();
  const [error, setError] = createSignal("");
  const tasks = createMemo(() =>
    props.rows.filter((row) => row.type === "Task"),
  );
  const otherItems = createMemo(() =>
    props.rows.filter((row) => row.type !== "Task"),
  );
  const [lanePosition, setLanePosition] = createSignal(1);
  const visible = createMemo(() =>
    columns().filter(
      (l) =>
        (l.id !== "lane-backlog1" || backlog() === "Show") &&
        (l.status !== "Done" || props.days !== "hidden"),
    ),
  );
  const order = createMemo(
    () => new Map(board()?.order.map((id, index) => [id, index])),
  );
  const [before, setBefore] = createSignal<Id<"items">>();
  const swimKeys = createMemo(() =>
    groupBy() === "None"
      ? [""]
      : groupBy() === "Tag"
        ? ["", ...props.tags]
        : ["1", "2", "3", ""],
  );
  const groupKey = (t: ItemView) =>
    groupBy() === "Tag"
      ? (t.tags[0] ?? "")
      : groupBy() === "Priority"
        ? String(t.priority ?? "")
        : "";
  const groupName = (key: string) =>
    groupBy() === "Tag"
      ? key
        ? "#" + key
        : "Untagged"
      : key
        ? priorityLabel(Number(key) as 1 | 2 | 3)
        : "No priority";
  const [moving, setMoving] = createSignal<ItemView>();
  const [destination, setDestination] = createSignal("");
  const [swim, setSwim] = createSignal("");
  const moveTask = createMutation(api.items.moveOnBoard);
  const laneRows = (laneId: string) =>
    tasks()
      .filter((item) => laneOf(item, columns()) === laneId)
      .sort(
        (a, b) =>
          (order().get(a._id) ?? Infinity) - (order().get(b._id) ?? Infinity),
      );
  const targets = () =>
    laneRows(destination()).filter(
      (item) =>
        item._id !== moving()?._id &&
        !item._id.startsWith("temp-") &&
        groupKey(item) === swim(),
    );

  const move = async (
    item: ItemView,
    laneId: string,
    target?: Id<"items">,
    swimKey?: string,
  ) => {
    if (
      item.areaId !== area() ||
      target === item._id ||
      item._id.startsWith("temp-") ||
      moveTask.pending()
    )
      return;
    setError("");
    try {
      await moveTask({
        areaId: area(),
        itemId: item._id,
        expectedUpdatedAt: item.updatedAt,
        revision: board()?.revision ?? 0,
        laneId,
        before: target,
        swim:
          swimKey !== undefined &&
          groupBy() !== "None" &&
          groupKey(item) !== swimKey
            ? { by: groupBy() as "Priority" | "Tag", key: swimKey }
            : undefined,
      });
      return true;
    } catch (reason) {
      setError(
        userError(
          reason,
          "Could not move this task. Check your connection and try again.",
        ),
      );
    }
  };
  const source = () => tasks().find((row) => row._id === drag());
  return (
    <div
      class="personal-board"
      data-density={density()}
      data-layout={grouped()}
    >
      <Show when={moving()}>
        {(task) => (
          <Modal
            title={"Move " + task().title}
            open
            showCloseButton
            onOpenChange={(open) => {
              if (!open) setMoving(undefined);
            }}
          >
            <form
              class="ui-dialog__form"
              onSubmit={async (event) => {
                event.preventDefault();
                const before = new FormData(event.currentTarget).get(
                  "before",
                ) as Id<"items"> | "";
                if (
                  await move(task(), destination(), before || undefined, swim())
                )
                  setMoving(undefined);
              }}
            >
              <Field label="Destination lane">
                <select
                  class="ui-input"
                  value={destination()}
                  onChange={(event) =>
                    setDestination(event.currentTarget.value)
                  }
                >
                  <For each={columns()} keyed={(lane) => lane.id}>
                    {(lane) => (
                      <option value={lane().id}>
                        {lane().name} · {lane().status}
                      </option>
                    )}
                  </For>
                </select>
              </Field>
              <Show when={groupBy() !== "None"}>
                <Field label={groupBy() === "Tag" ? "First tag" : "Priority"}>
                  <select
                    class="ui-input"
                    value={swim()}
                    onChange={(event) => setSwim(event.currentTarget.value)}
                  >
                    <For each={swimKeys()}>
                      {(key) => <option value={key}>{groupName(key)}</option>}
                    </For>
                  </select>
                </Field>
              </Show>
              <Field label="Position">
                <select class="ui-input" name="before">
                  <option value="">At the end</option>
                  <For each={targets()} keyed={items.key}>
                    {(row) => (
                      <option value={row()._id}>Before {row().title}</option>
                    )}
                  </For>
                </select>
              </Field>
              <Show when={error()}>
                <p role="alert">{error()}</p>
              </Show>
              <Button
                type="submit"
                variant="primary"
                pending={moveTask.pending()}
              >
                Move task
              </Button>
            </form>
          </Modal>
        )}
      </Show>
      <Show when={!moving() && error()}>
        <p role="alert">{error()}</p>
      </Show>
      <FailedCaptures
        queue={failures}
        scope={workspaceId}
        label={(value) => value.title}
        retry={(value) => items.createItem(value)}
      />
      <Show when={grouped() === "Columns"}>
        <p class="board-scroll-hint">
          Lane {Math.min(lanePosition(), visible().length)} of{" "}
          {visible().length} · Scroll sideways for more
        </p>
      </Show>
      <div
        class="personal-lanes"
        onScroll={(e) => {
          const el = e.currentTarget;
          const left = el.getBoundingClientRect().left;
          const nearest = Array.from(el.children).findIndex(
            (child) =>
              child.getBoundingClientRect().right > left + el.clientWidth / 2,
          );
          setLanePosition(Math.max(1, nearest + 1));
        }}
        tabindex={grouped() === "Columns" ? 0 : undefined}
        aria-label={
          grouped() === "Columns"
            ? "Task lanes, scroll sideways for more"
            : undefined
        }
      >
        <For each={visible()} keyed={(lane) => lane.id}>
          {(lane) => {
            const rows = createMemo(() => laneRows(lane().id));
            const accepts = () => !!source();
            const insertion = (event: DragEvent) => {
              const card = (event.target as HTMLElement).closest<HTMLElement>(
                "article[data-task]",
              );
              if (!card) return;
              const box = card.getBoundingClientRect();
              const node =
                event.clientY < box.top + box.height / 2
                  ? card
                  : (card.nextElementSibling as HTMLElement | null);
              return node?.dataset.task as Id<"items"> | undefined;
            };
            return (
              <section
                class={{
                  "valid-lane": accepts(),
                  "lane-folded":
                    lane().status === "Done" && collapse() === "Collapsed",
                }}
                onDragOver={(e) => {
                  if (accepts()) {
                    e.preventDefault();
                    setBefore(insertion(e));
                  }
                }}
                onDrop={(e) => {
                  const item = source();
                  if (
                    !item ||
                    e.dataTransfer?.getData("application/x-lifeos-task") !==
                      item._id
                  )
                    return;
                  e.preventDefault();
                  setDrag(undefined);
                  setBefore(undefined);
                  void move(
                    item,
                    lane().id,
                    insertion(e),
                    (e.target as HTMLElement).closest<HTMLElement>(
                      "[data-swim]",
                    )?.dataset.swim,
                  );
                }}
              >
                <h3>
                  <i data-status={lane().status} />
                  <b title={lane().name}>{lane().name}</b>{" "}
                  <span>{rows().length}</span>
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const input = e.currentTarget.elements.namedItem(
                      "title",
                    ) as HTMLInputElement;
                    const title = input.value.trim();
                    if (!title) return;
                    input.value = "";
                    setError("");
                    const scope = workspaceId();
                    const draft: ItemInput = {
                      title,
                      areaId: area(),
                      type: "Task",
                      status: lane().status,
                      boardLaneId: lane().id,
                      priority: (Number(props.priority) || null) as
                        1 | 2 | 3 | null,
                      tags: props.tag ? [props.tag] : [],
                      parentId: null,
                      dueDate: null,
                      amount: null,
                      financialState: null,
                      description: null,
                    };
                    const ok = await items.createItem(draft);
                    if (ok) props.clearQuery();
                    else {
                      failures.add(scope, draft);
                      setError(items.error() ?? "Could not create task.");
                    }
                  }}
                >
                  <input
                    name="title"
                    aria-label={"New task in " + lane().name}
                    placeholder="+ Add task"
                    maxlength="200"
                    title={
                      "Add task · " +
                      lane().status +
                      (props.priority && props.priority !== "0"
                        ? " · " +
                          priorityLabel(Number(props.priority) as 1 | 2 | 3)
                        : "") +
                      (props.tag ? " · #" + props.tag : "")
                    }
                    required
                  />
                  <small class="lane-capture-status">
                    Adds as {lane().status}
                    {props.priority && props.priority !== "0"
                      ? " · " +
                        priorityLabel(Number(props.priority) as 1 | 2 | 3)
                      : ""}
                    {props.tag ? " · #" + props.tag : ""}
                  </small>
                </form>
                <For each={swimKeys()}>
                  {(key) => {
                    const subset = () =>
                      rows().filter((t) => groupKey(t) === key);
                    const [fold, setFold] = createSignal(false);
                    return (
                      <div data-swim={key}>
                        <Show when={groupBy() !== "None"}>
                          <button
                            class="swim-head"
                            aria-expanded={fold() ? "false" : "true"}
                            onClick={() => setFold(!fold())}
                          >
                            {fold() ? "▸" : "▾"} {groupName(key)} ·{" "}
                            {subset().length}
                          </button>
                        </Show>
                        <Show when={!fold() || groupBy() === "None"}>
                          <For
                            each={subset()}
                            keyed={items.key}
                            fallback={
                              <Show when={accepts()}>
                                <p>Drop a task here</p>
                              </Show>
                            }
                          >
                            {(row) => {
                              const pending = () =>
                                row()._id.startsWith("temp-");
                              const [renaming, rename] = createSignal(false);
                              const [submitting, submit] = createSignal(false);
                              return (
                                <article
                                  data-motion-key={items.key(row())}
                                  aria-current={
                                    panel.search().item === row()._id
                                      ? "true"
                                      : undefined
                                  }
                                  draggable={
                                    pending() || renaming() ? "false" : "true"
                                  }
                                  onDragStart={(e) => {
                                    setDrag(row()._id);
                                    e.dataTransfer?.setData(
                                      "application/x-lifeos-task",
                                      row()._id,
                                    );
                                  }}
                                  data-task={row()._id}
                                  onDragEnd={() => {
                                    setDrag(undefined);
                                    setBefore(undefined);
                                  }}
                                  class={{
                                    lifted: drag() === row()._id,
                                    "insert-before": before() === row()._id,
                                    "board-child": !!row().parentId,
                                  }}
                                >
                                  <Show
                                    when={!renaming()}
                                    fallback={
                                      <form
                                        onSubmit={async (event) => {
                                          event.preventDefault();
                                          const title = String(
                                            new FormData(
                                              event.currentTarget,
                                            ).get("title") ?? "",
                                          ).trim();
                                          if (!title || submitting()) return;
                                          submit(true);
                                          const ok = await items.updateItem(
                                            row()._id,
                                            {
                                              ...itemInput(row()),
                                              title,
                                            },
                                          );
                                          submit(false);
                                          if (ok) rename(false);
                                          else
                                            setError(
                                              items.error() ?? "Rename failed",
                                            );
                                        }}
                                      >
                                        <input
                                          name="title"
                                          aria-label="Rename task"
                                          required
                                          value={row().title}
                                          ref={(el) =>
                                            queueMicrotask(() => {
                                              el.focus();
                                              el.select();
                                            })
                                          }
                                          onKeyDown={(e) => {
                                            if (e.key === "Escape") {
                                              e.stopPropagation();
                                              rename(false);
                                            }
                                          }}
                                        />
                                        <button
                                          type="submit"
                                          disabled={submitting()}
                                        >
                                          Save
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => rename(false)}
                                        >
                                          Cancel
                                        </button>
                                      </form>
                                    }
                                  >
                                    <button
                                      disabled={pending()}
                                      title="Alt + Left/Right moves a task. Alt + Enter marks it done."
                                      aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+Enter"
                                      onKeyDown={(event) => {
                                        if (
                                          !event.altKey ||
                                          event.repeat ||
                                          ![
                                            "ArrowLeft",
                                            "ArrowRight",
                                            "Enter",
                                          ].includes(event.key)
                                        )
                                          return;
                                        event.preventDefault();
                                        const next =
                                          event.key === "Enter"
                                            ? "Done"
                                            : visible()[
                                                visible().findIndex(
                                                  (l) => l.id === lane().id,
                                                ) +
                                                  (event.key === "ArrowLeft"
                                                    ? -1
                                                    : 1)
                                              ]?.id;
                                        if (next) void move(row(), next);
                                      }}
                                      onClick={() =>
                                        panel.search().item === row()._id
                                          ? rename(true)
                                          : panel.openItem(row()._id)
                                      }
                                    >
                                      <strong>{row().title}</strong>
                                      <Show
                                        when={row().relations?.some((r) => {
                                          const blocker = items.itemById(
                                            r.target,
                                          );
                                          return (
                                            r.kind === "blockedBy" &&
                                            blocker?.type === "Task" &&
                                            !blocker.archived &&
                                            blocker.status !== "Done"
                                          );
                                        })}
                                      >
                                        <small data-priority="1">Blocked</small>
                                      </Show>
                                      <Show when={fields() === "Details"}>
                                        <Show when={row().priority}>
                                          <small
                                            data-priority={
                                              lane().status === "Done"
                                                ? 0
                                                : row().priority
                                            }
                                          >
                                            {priorityLabel(row().priority)}
                                          </small>
                                        </Show>
                                        <Show when={row().dueDate}>
                                          <small>
                                            {dueDateLabel(row().dueDate)}
                                          </small>
                                        </Show>
                                        <For each={row().tags}>
                                          {(t) => <small>#{t}</small>}
                                        </For>
                                      </Show>
                                    </button>
                                  </Show>
                                  <BoardFamily item={row()} />
                                  <div class="board-card-actions">
                                    <Button
                                      size="compact"
                                      aria-label={"Move " + row().title}
                                      disabled={pending() || moveTask.pending()}
                                      onClick={() => {
                                        setError("");
                                        setDestination(lane().id);
                                        setSwim(groupKey(row()));
                                        setMoving(row());
                                      }}
                                    >
                                      Move
                                    </Button>
                                    <TaskActions item={row()} />
                                  </div>
                                </article>
                              );
                            }}
                          </For>
                        </Show>
                      </div>
                    );
                  }}
                </For>
              </section>
            );
          }}
        </For>
      </div>
      <Show when={otherItems().length > 0}>
        <section class="board-other-items" aria-label="Other Items">
          <h3>
            Other Items <span>{otherItems().length}</span>
          </h3>
          <div class="board-other-grid">
            <For each={otherItems()} keyed={items.key}>
              {(row) => (
                <article
                  data-motion-key={items.key(row())}
                  class={{ "board-child": !!row().parentId }}
                >
                  <button
                    type="button"
                    onClick={() => panel.openItem(row()._id)}
                  >
                    <span class="board-other-type">
                      <Icon name={itemIcon(row().type)} size={16} />{" "}
                      {row().type ?? "Unsorted"}
                    </span>
                    <strong>{row().title}</strong>
                    <Show when={fields() === "Details"}>
                      <Show when={row().dueDate}>
                        <small>{dueDateLabel(row().dueDate)}</small>
                      </Show>
                      <Show
                        when={
                          row().type === "Expense" || row().type === "Income"
                        }
                      >
                        <small>{itemStatusLabel(row())}</small>
                      </Show>
                      <Show when={row().amount !== undefined}>
                        <small>
                          {new Intl.NumberFormat(undefined, {
                            maximumFractionDigits: 2,
                          }).format(row().amount ?? 0)}
                        </small>
                      </Show>
                      <For each={row().tags}>
                        {(tag) => <small>#{tag}</small>}
                      </For>
                    </Show>
                  </button>
                  <BoardFamily item={row()} />
                </article>
              )}
            </For>
          </div>
        </section>
      </Show>
    </div>
  );
}
