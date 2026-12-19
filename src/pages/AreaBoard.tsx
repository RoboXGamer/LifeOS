import { createMemo, createSignal, For, Show, type Accessor } from "solid-js";
import type { Id } from "../../convex/_generated/dataModel";
import { useItems, type ItemView } from "../features/items/context";
import { boardTasks, itemInput } from "../features/items/board";
import { priorityLabel, dueDateLabel } from "../features/items/types";
import { useItemPanelRoute } from "../features/items/routing";
import "./AreaBoard.css";
import { defaults, laneOf } from "../../convex/lib/board";
import { api } from "../../convex/_generated/api";
import { createMutation, toError } from "../convex";
import { LaneEditor } from "./LaneEditor";

export function preference(
  area: Accessor<string>,
  key: string,
  options: string[] | (() => string[]),
) {
  const choices = () => (typeof options === "function" ? options() : options);
  const storageKey = () => "lifeos.area." + area() + "." + key;
  const [value, set] = createSignal<string>(() => {
    const id = storageKey();
    try {
      const saved = localStorage.getItem(id);
      if (saved && choices().includes(saved)) return saved;
    } catch {
      /* Private browsing may disable storage. */
    }
    return choices()[0];
  });
  return [
    value,
    (next: string) => {
      if (!choices().includes(next)) return;
      set(next);
      try {
        localStorage.setItem(storageKey(), next);
      } catch {
        /* Session only. */
      }
    },
  ] as const;
}

export function AreaBoard(props: {
  areaId: Id<"areas">;
  rows: ItemView[];
  query: string;
  clearQuery: () => void;
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const area = () => props.areaId;
  const [density, setDensity] = preference(area, "density", [
    "Comfortable",
    "Compact",
  ]);
  const [grouped, setGrouped] = preference(area, "grouped", [
    "Columns",
    "Grouped list",
  ]);
  const [collapse, setCollapse] = preference(area, "collapse", [
    "Expanded",
    "Collapsed",
  ]);
  const [days, setDays] = preference(area, "done", ["", "7", "30", "hidden"]);
  const [fields, setFields] = preference(area, "fields", [
    "Details",
    "Titles only",
  ]);
  const [priority, setPriority] = preference(area, "priority", [
    "",
    "1",
    "2",
    "3",
    "0",
  ]);
  const [drag, setDrag] = createSignal<string>();
  const [error, setError] = createSignal("");
  const tags = createMemo(() =>
    [
      ...new Set(
        props.rows
          .filter((row) => row.type === "Task")
          .flatMap((row) => row.tags),
      ),
    ].sort(),
  );
  const [savedTag, setTag] = preference(area, "tag", () => ["", ...tags()]);
  const tag = () => (tags().includes(savedTag()) ? savedTag() : "");
  const tasks = createMemo(() =>
    boardTasks(props.rows, props.query, priority(), tag(), days(), Date.now()),
  );
  const reset = () => {
    props.clearQuery();
    setPriority("");
    setTag("");
  };
  const board = () => items.areas().find((a) => a._id === area())?.board;
  const columns = () => board()?.lanes ?? defaults;
  const visible = createMemo(() =>
    columns().filter((l) => l.status !== "Done" || days() !== "hidden"),
  );
  const order = createMemo(
    () => new Map(board()?.order.map((id, index) => [id, index])),
  );
  const [editing, setEditing] = createSignal(false);
  const [before, setBefore] = createSignal<Id<"items">>();
  const moveTask = createMutation(api.items.moveOnBoard);
  const move = async (item: ItemView, laneId: string, target?: Id<"items">) => {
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
      });
    } catch (reason) {
      setError(toError(reason).message);
    }
  };
  const source = () => tasks().find((row) => row._id === drag());
  return (
    <div
      class="personal-board"
      data-density={density()}
      data-layout={grouped()}
    >
      <div class="board-options">
        <select
          aria-label="Lane layout"
          value={grouped()}
          onChange={(e) => setGrouped(e.currentTarget.value)}
        >
          <option>Columns</option>
          <option>Grouped list</option>
        </select>
        <button onClick={() => setEditing(true)}>Manage lanes</button>
        <Show when={editing()}>
          <LaneEditor
            areaId={area()}
            lanes={columns()}
            revision={board()?.revision ?? 0}
            close={() => setEditing(false)}
          />
        </Show>
        <select
          aria-label="Priority"
          value={priority()}
          onChange={(e) => setPriority(e.currentTarget.value)}
        >
          <option value="">All priorities</option>
          <For each={[1, 2, 3] as const}>
            {(p) => <option value={p}>{priorityLabel(p)}</option>}
          </For>
          <option value="0">No priority</option>
        </select>
        <select
          aria-label="Tag"
          value={tag()}
          onChange={(e) => setTag(e.currentTarget.value)}
        >
          <option value="">All tags</option>
          <For each={tags()}>{(t) => <option value={t}>#{t}</option>}</For>
        </select>
        <Show when={priority() || tag() || props.query}>
          <button onClick={reset}>Clear filters</button>
        </Show>
        <select
          aria-label="Completed tasks"
          value={days()}
          onChange={(e) => setDays(e.currentTarget.value)}
        >
          <option value="">All done</option>
          <option value="7">Done · 7 days</option>
          <option value="30">Done · 30 days</option>
          <option value="hidden">Hide done</option>
        </select>
        <select
          aria-label="Card density"
          value={density()}
          onChange={(e) => setDensity(e.currentTarget.value)}
        >
          <option>Comfortable</option>
          <option>Compact</option>
        </select>
        <select
          aria-label="Card fields"
          value={fields()}
          onChange={(e) => setFields(e.currentTarget.value)}
        >
          <option>Details</option>
          <option>Titles only</option>
        </select>
      </div>
      <Show when={error()}>
        <p role="alert">{error()}</p>
      </Show>
      <div class="personal-lanes">
        <For each={visible()} keyed={(lane) => lane.id}>
          {(lane) => {
            const rows = createMemo(() =>
              tasks()
                .filter((item) => laneOf(item, columns()) === lane().id)
                .sort(
                  (a, b) =>
                    (order().get(a._id) ?? Infinity) -
                    (order().get(b._id) ?? Infinity),
                ),
            );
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
            const [saving, setSaving] = createSignal(false);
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
                  void move(item, lane().id, insertion(e));
                }}
              >
                <h3>
                  <i data-status={lane().status} />
                  {lane().name} <span>{rows().length}</span>
                  <Show when={lane().status === "Done"}>
                    <button
                      aria-label={
                        collapse() === "Collapsed"
                          ? "Expand done lanes"
                          : "Collapse done lanes"
                      }
                      onClick={() =>
                        setCollapse(
                          collapse() === "Collapsed" ? "Expanded" : "Collapsed",
                        )
                      }
                    >
                      {collapse() === "Collapsed" ? "+" : "−"}
                    </button>
                  </Show>
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const input = e.currentTarget.elements.namedItem(
                      "title",
                    ) as HTMLInputElement;
                    const title = input.value.trim();
                    if (!title || saving()) return;
                    setSaving(true);
                    setError("");
                    const ok = await items.createItem({
                      title,
                      areaId: area(),
                      type: "Task",
                      status: lane().status,
                      boardLaneId: lane().id,
                      priority: (Number(priority()) || null) as
                        1 | 2 | 3 | null,
                      tags: tag() ? [tag()] : [],
                      parentId: null,
                      dueDate: null,
                      amount: null,
                      financialState: null,
                      description: null,
                    });
                    setSaving(false);
                    if (ok) {
                      input.value = "";
                      props.clearQuery();
                      input.focus();
                    } else setError(items.error() ?? "Could not create task.");
                  }}
                >
                  <input
                    name="title"
                    aria-label={"New task in " + lane().name}
                    placeholder="+ Add task"
                    readonly={saving()}
                    required
                  />
                </form>
                <For
                  each={rows()}
                  keyed={items.key}
                  fallback={<p>Drop a task here</p>}
                >
                  {(row) => {
                    const pending = () => row()._id.startsWith("temp-");
                    const [renaming, rename] = createSignal(false);
                    const [submitting, submit] = createSignal(false);
                    return (
                      <article
                        data-motion-key={items.key(row())}
                        aria-current={
                          panel.search().item === row()._id ? "true" : undefined
                        }
                        draggable={pending() || renaming() ? "false" : "true"}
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
                        }}
                      >
                        <Show
                          when={!renaming()}
                          fallback={
                            <form
                              onSubmit={async (event) => {
                                event.preventDefault();
                                const title = String(
                                  new FormData(event.currentTarget).get(
                                    "title",
                                  ) ?? "",
                                ).trim();
                                if (!title || submitting()) return;
                                submit(true);
                                const ok = await items.updateItem(row()._id, {
                                  ...itemInput(row()),
                                  title,
                                });
                                submit(false);
                                if (ok) rename(false);
                                else setError(items.error() ?? "Rename failed");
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
                              <button type="submit" disabled={submitting()}>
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
                                !["ArrowLeft", "ArrowRight", "Enter"].includes(
                                  event.key,
                                )
                              )
                                return;
                              event.preventDefault();
                              const next =
                                event.key === "Enter"
                                  ? "Done"
                                  : visible()[
                                      visible().findIndex(
                                        (l) => l.id === lane().id,
                                      ) + (event.key === "ArrowLeft" ? -1 : 1)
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
                                <small>{dueDateLabel(row().dueDate)}</small>
                              </Show>
                              <For each={row().tags}>
                                {(t) => <small>#{t}</small>}
                              </For>
                            </Show>
                          </button>
                        </Show>
                        <select
                          disabled={pending()}
                          aria-label={"Move " + row().title}
                          value={lane().id}
                          onChange={(e) => {
                            const next = e.currentTarget.value;
                            e.currentTarget.value = lane().id;
                            void move(row(), next);
                          }}
                        >
                          <For each={columns()} keyed={(s) => s.id}>
                            {(s) => <option value={s().id}>{s().name}</option>}
                          </For>
                        </select>
                      </article>
                    );
                  }}
                </For>
              </section>
            );
          }}
        </For>
      </div>
    </div>
  );
}
