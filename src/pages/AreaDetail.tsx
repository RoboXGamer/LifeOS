import { TaskActionsContext } from "../features/items/TaskActions";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  Show,
  Switch,
} from "solid-js";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "@solidjs/router";
import type { Id } from "../../convex/_generated/dataModel";
import { api } from "../../convex/_generated/api";
import { Icon, type IconName } from "../Icon";
import { Button, EmptyState, LoadingRegion, Notice } from "../components/ui";
import {
  createMutation,
  createQuery,
  userError,
  useConvexClient,
} from "../convex";
import { useItems, type ItemView } from "../features/items/context";
import { ItemTable, ItemTableRow } from "../features/items/ItemTable";
import { useItemPanelRoute } from "../features/items/routing";
import { AreaEditor, type AreaInput } from "./Areas";
import "./AreaDetail.css";
import { AreaBoard, BoardOptions, createBoardOptions } from "./AreaBoard";
import {
  AreaToolbar,
  AreaPopover,
  createAreaFilters,
  preference,
} from "./AreaControls";
import { ActionMenu } from "../components/ui/ActionMenu";
import AreaCalendar from "./AreaCalendar";
import {
  localDateKey,
  dateFromKey,
  compactDateLabel,
} from "../features/items/dates";
import { useWorkspaces } from "../features/workspaces/context";
import { AreaReview } from "../features/AreaReview";

const views = ["table", "board", "calendar"] as const;
type View = (typeof views)[number];

export default function AreaDetail() {
  const [menuId, setMenuId] = createSignal("");
  const taskAt = (target: EventTarget | null) => {
    const node = (target as Element)?.closest<HTMLElement>(
      "[data-task],[data-drag-item]",
    );
    const id = node?.dataset.task ?? node?.dataset.dragItem;
    return allAreaItems().find(
      (t) => t._id === id && t.type === "Task" && !t._id.startsWith("temp-"),
    );
  };
  const archive = async (row: Pick<ItemView, "title" | "_id">) => {
    if (
      confirm("Archive " + row.title + "? You can restore it from Archive.") &&
      !(await items.setArchived(row._id, true))
    )
      setError(items.error() ?? "Could not archive task.");
  };
  const params = useParams<{ areaId: string }>();
  const items = useItems();
  const panel = useItemPanelRoute();
  const location = useLocation();
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const search = () =>
    typeof location.query.q === "string" ? location.query.q : "";
  const setSearch = (q: string) =>
    setParams({ q: q || undefined }, { replace: true });
  const [expanded, setExpanded] = createSignal(new Map<string, boolean>());
  const [editingArea, setEditingArea] = createSignal(false);
  const [exportError, setExportError] = createSignal("");
  const client = useConvexClient();
  const download = async () => {
    setExportError("");
    try {
      const data = await client.query(api.items.exportArea, {
        areaId: areaId(),
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      link.download =
        "LifeOS-" + data.area.name.replace(/[^\p{L}\p{N}_-]+/gu, "-") + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (e) {
      setExportError(
        userError(
          e,
          "Could not export this Area. Check your connection and try again.",
        ),
      );
    }
  };
  const [error, setError] = createSignal<string | null>(null);
  const updateAreaMutation = createMutation(api.areas.update);
  const areaId = () => params.areaId as Id<"areas">;
  const workspace = useWorkspaces();
  const personal = () => workspace.activeWorkspace()?.shared === false;
  const area = () => items.areas().find((entry) => entry._id === areaId());
  const [layout, remember] = preference(areaId, "layout", [
    "table",
    "list",
    "board",
    "calendar",
  ]);
  const base = () => "/app/areas/" + areaId();
  const view = (): View => {
    if (location.pathname.endsWith("/calendar")) return "calendar";
    const requested = location.query.view;
    const chosen =
      requested === "table" ||
      requested === "list" ||
      requested === "board" ||
      requested === "calendar"
        ? requested
        : personal()
          ? layout()
          : "table";
    if (chosen === "calendar") return "calendar";
    return chosen === "board" && personal() ? "board" : "table";
  };
  const href = (dest: View) => {
    const params = new URLSearchParams(location.search);
    if (dest === "calendar") params.delete("view");
    else params.set("view", dest);
    return (
      base() +
      (dest === "calendar" ? "/calendar" : "") +
      (params.size ? "?" + params : "")
    );
  };
  // Give the initial history entry a stable view before another choice changes the preference.
  createEffect(
    () =>
      area() && {
        url: href(view()),
        current: location.pathname + location.search,
        hash: location.hash,
        selected: view(),
        save: personal() && layout() !== view(),
      },
    (entry) => {
      if (!entry) return;
      if (entry.url !== entry.current)
        navigate(entry.url + entry.hash, { replace: true, scroll: false });
      if (entry.save) remember(entry.selected);
    },
  );
  const selectedDate = () => {
    const day = location.query.day;
    return typeof day === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      localDateKey(dateFromKey(day)) === day
      ? day
      : localDateKey();
  };
  const createItem = () =>
    panel.createItem({
      area: areaId(),
      date: view() === "calendar" ? selectedDate() : undefined,
    });
  const source = createQuery(
    api.items.listByArea,
    () => (area() ? { areaId: areaId() } : "skip"),
    { initialValue: [] },
  );
  const allAreaItems = createMemo(() =>
    items.agendaItems(source() ?? []).filter((row) => row.areaId === areaId()),
  );
  const filters = createAreaFilters(areaId, allAreaItems, search);
  const options = createBoardOptions(areaId);
  const filtered = () => !!search().trim() || !!filters.active().length;
  const families = createMemo(() => {
    const rows = allAreaItems();
    const matches = new Set(filters.matches().map((row) => row._id));
    const children = new Map<string, ItemView[]>();
    for (const row of rows)
      if (row.parentId && matches.has(row._id)) {
        const group = children.get(row.parentId) ?? [];
        group.push(row);
        children.set(row.parentId, group);
      }
    return rows
      .filter(
        (row) =>
          !row.parentId && (matches.has(row._id) || children.has(row._id)),
      )
      .map((item) => ({
        item,
        children: children.get(item._id) ?? [],
        context: !matches.has(item._id),
      }));
  });
  const setAllFamilies = (open: boolean) =>
    setExpanded(new Map(families().map((f) => [f.item._id, open])));
  const open = (itemId: Id<"items">) => panel.openItem(itemId);
  const toggleTask = (itemId: Id<"items">, done: boolean) =>
    void items.setTaskDone(itemId, done);
  const saveArea = async (input: AreaInput) => {
    try {
      const currentArea = area();
      if (!currentArea) throw new Error("Area not found.");
      await updateAreaMutation({
        areaId: areaId(),
        expectedUpdatedAt: currentArea.updatedAt,
        ...input,
      });
      setEditingArea(false);
      setError(null);
    } catch (reason) {
      setError(
        userError(
          reason,
          "Could not update this Area. Check your connection and try again.",
        ),
      );
    }
  };
  const openAreaEditor = () => {
    setEditingArea(true);
  };
  return (
    <section
      class="area-detail-page"
      data-view={view()}
      onContextMenu={(e) => {
        const row = taskAt(e.target);
        if (
          !row ||
          !personal() ||
          (e.target as Element).closest("input,textarea,select")
        )
          return;
        e.preventDefault();
        setMenuId(row._id);
      }}
      onKeyDown={(e) => {
        if (
          !personal() ||
          (e.target as Element).closest(
            "input,textarea,select,[contenteditable=true]",
          )
        )
          return;
        const row = taskAt(e.target);
        if (!row) return;
        if (e.key === "Delete" && !e.repeat) {
          e.preventDefault();
          void archive(row);
        }
      }}
    >
      <TaskActionsContext
        value={{
          get enabled() {
            return personal();
          },
          get current() {
            return menuId();
          },
          setCurrent: setMenuId,
          open: (id, mode) => panel.openItem(id, mode),
          toggle: toggleTask,
          archive,
        }}
      >
        <LoadingRegion ready={items.ready()} fallback={<p>Loading Area…</p>}>
          <Show when={area()} fallback={<AreaUnavailable />}>
            {(currentArea) => (
              <>
                <header class="area-detail-topbar">
                  <nav class="area-breadcrumb" aria-label="Breadcrumb">
                    <a href="/app/areas">Areas</a>
                    <Icon name="chevronRight" size={14} />
                    <span aria-current="page">{currentArea().name}</span>
                  </nav>
                  <div class="area-identity">
                    <span
                      class="area-summary-art"
                      style={{ "--_area-color": currentArea().color }}
                    >
                      <Icon name={currentArea().icon as IconName} size={22} />
                    </span>
                    <h1 title={currentArea().name}>{currentArea().name}</h1>
                    <ActionMenu
                      label="Area actions"
                      actions={[
                        {
                          label: "Edit area",
                          icon: "edit",
                          onSelect: openAreaEditor,
                        },
                        ...(personal() &&
                        workspace.activeWorkspace()?.role === "owner"
                          ? [
                              {
                                label:
                                  "Export area as JSON · Includes archived items",
                                onSelect: download,
                              },
                            ]
                          : []),
                      ]}
                    />
                    <Button
                      variant="primary"
                      onClick={createItem}
                      title={
                        view() === "calendar"
                          ? "New item · " + compactDateLabel(selectedDate())
                          : undefined
                      }
                    >
                      <Icon name="plus" size={17} /> New item
                    </Button>
                  </div>
                  <Show when={currentArea().description}>
                    {(description) => (
                      <p class="area-description">{description()}</p>
                    )}
                  </Show>
                  <Show when={personal() && workspace.activeWorkspace()?.role === "owner"}>
                    <AreaReview area={currentArea()} />
                  </Show>
                </header>
                <Show when={error()}>
                  {(message) => (
                    <Notice tone="error" onDismiss={() => setError(null)}>
                      {message()}
                    </Notice>
                  )}
                </Show>
                <Show when={exportError()}>
                  {(message) => (
                    <Notice tone="error" onDismiss={() => setExportError("")}>
                      {message()}{" "}
                      <Button size="compact" onClick={download}>
                        Retry
                      </Button>
                    </Notice>
                  )}
                </Show>
                <div class="area-view-tools">
                  <nav class="area-view-links" aria-label="Area views">
                    <For
                      each={views.filter(
                        (dest) => dest !== "board" || personal(),
                      )}
                    >
                      {(dest) => (
                        <a
                          href={href(dest)}
                          aria-current={view() === dest ? "page" : undefined}
                        >
                          {dest[0].toUpperCase() + dest.slice(1)}
                        </a>
                      )}
                    </For>
                  </nav>
                  <AreaToolbar
                    filters={filters}
                    query={search()}
                    onQuery={setSearch}
                  >
                    <Show when={view() === "board"}>
                      <BoardOptions options={options} />
                    </Show>
                    <Show
                      when={
                        view() === "table" &&
                        families().some((family) => family.children.length)
                      }
                    >
                      <AreaPopover label="View options">
                        <Button onClick={() => setAllFamilies(true)}>
                          Expand all families
                        </Button>
                        <Button onClick={() => setAllFamilies(false)}>
                          Collapse all families
                        </Button>
                      </AreaPopover>
                    </Show>
                  </AreaToolbar>
                </div>
                <Show when={source()?.length === 500}>
                  <Notice tone="warning">
                    This Area reached the query limit. Some items may be
                    missing.
                  </Notice>
                </Show>
                <Show when={filtered() && !filters.matches().length}>
                  <p role="status">
                    No matching items. Try another search or clear filters.
                  </p>
                </Show>
                <Switch>
                  <Match when={view() === "board"}>
                    <AreaBoard
                      options={options}
                      rows={filters.matches()}
                      tags={filters.tags()}
                      priority={filters.priority()}
                      tag={filters.tag()}
                      days={filters.days()}
                      clearQuery={() => setSearch("")}
                    />
                  </Match>
                  <Match when={view() === "calendar"}>
                    <AreaCalendar
                      areaId={areaId()}
                      rows={filters.matches()}
                      date={selectedDate()}
                    />
                  </Match>
                  <Match when={view() === "table"}>
                    <ItemTable label={currentArea().name}>
                      <For
                        each={families()}
                        keyed={(family) => items.key(family.item)}
                      >
                        {(family) => {
                          const item = () => family().item;
                          const isExpanded = () =>
                            expanded().get(item()._id) ??
                            (family().context ||
                              family().children.some(
                                (child) => child._id === panel.search().item,
                              ));
                          return (
                            <section
                              data-motion-key={items.key(item())}
                              class="area-family"
                              role="presentation"
                            >
                              <Show when={family().context}>
                                <small class="area-parent-context">
                                  Parent of matching items
                                </small>
                              </Show>
                              <ItemTableRow
                                item={item()}
                                childCount={family().children.length}
                                expanded={isExpanded()}
                                onToggleExpanded={() =>
                                  setExpanded(
                                    new Map(expanded()).set(
                                      item()._id,
                                      !isExpanded(),
                                    ),
                                  )
                                }
                                onOpen={open}
                                onToggleTask={toggleTask}
                              />
                              <Show when={isExpanded()}>
                                <div class="area-children" role="presentation">
                                  <For
                                    each={family().children}
                                    keyed={items.key}
                                  >
                                    {(child) => (
                                      <ItemTableRow
                                        item={child()}
                                        isChild
                                        onOpen={open}
                                        onToggleTask={toggleTask}
                                      />
                                    )}
                                  </For>
                                </div>
                              </Show>
                            </section>
                          );
                        }}
                      </For>
                    </ItemTable>
                    <Show when={!allAreaItems().length && !filtered()}>
                      <EmptyState
                        icon="list"
                        title="Nothing here yet"
                        text="Use New item to add your first task, note, event or transaction."
                      />
                    </Show>
                  </Match>
                </Switch>
              </>
            )}
          </Show>
        </LoadingRegion>
      </TaskActionsContext>
      <Show when={area()}>
        {(current) => (
          <AreaEditor
            area={current()}
            open={editingArea()}
            onClose={() => setEditingArea(false)}
            onSave={(input) => void saveArea(input)}
          />
        )}
      </Show>
    </section>
  );
}

function AreaUnavailable() {
  return (
    <EmptyState
      icon="folder"
      title="Area unavailable"
      text="This Area may have been archived or removed."
    >
      <a class="primary-action" href="/app/areas">
        Return to Areas
      </a>
    </EmptyState>
  );
}
