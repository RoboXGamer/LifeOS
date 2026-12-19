import { createSignal, For, Show } from "solid-js";
import { useParams } from "@solidjs/router";
import type { Id } from "../../convex/_generated/dataModel";
import { api } from "../../convex/_generated/api";
import { Icon, type IconName } from "../Icon";
import { Button, EmptyState, Notice } from "../components/ui";
import { createMutation, toError } from "../convex";
import { useItems, type ItemType } from "../features/items/context";
import { ItemTableHeader, ItemTableRow } from "../features/items/ItemTable";
import { useItemPanelRoute } from "../features/items/routing";
import { AreaEditor, type AreaInput } from "./Areas";
import "./AreaDetail.css";
import { AreaBoard, preference } from "./AreaBoard";
import { matchesItem } from "../features/items/board";
import { useWorkspaces } from "../features/workspaces/context";

const types: Array<ItemType | "All"> = [
  "All",
  "Task",
  "Note",
  "Event",
  "Expense",
  "Income",
];

export default function AreaDetail() {
  const params = useParams<{ areaId: string }>();
  const items = useItems();
  const panel = useItemPanelRoute();
  const [search, setSearch] = createSignal("");
  const [type, setType] = createSignal<ItemType | "All">("All");
  const [expanded, setExpanded] = createSignal(new Set<string>());
  const [editingArea, setEditingArea] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const updateAreaMutation = createMutation(api.areas.update);
  const areaId = () => params.areaId as Id<"areas">;
  const workspace = useWorkspaces();
  const personal = () => workspace.activeWorkspace()?.shared === false;
  const [layout, setLayout] = preference(areaId, "layout", ["list", "board"]);
  const board = () => personal() && layout() === "board";
  const area = () => items.areas().find((entry) => entry._id === areaId());
  const allAreaItems = () =>
    items.activeItems.filter((item) => item.areaId === areaId());
  const topLevelItems = () => {
    const query = search().trim().toLowerCase();
    return allAreaItems().filter((item) => {
      if (item.parentId !== null) return false;
      const family = [item, ...items.childrenOf(item._id)];
      const matchesType =
        type() === "All" || family.some((entry) => entry.type === type());
      const matchesSearch =
        !query || family.some((entry) => matchesItem(entry, query));
      return matchesType && matchesSearch;
    });
  };
  const toggleExpanded = (itemId: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };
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
      setError(toError(reason).message);
    }
  };
  const openAreaEditor = () => {
    panel.close();
    setEditingArea(true);
  };
  return (
    <section class="area-detail-page">
      <Show when={area()} fallback={<AreaUnavailable />}>
        {(currentArea) => (
          <>
            <header class="area-detail-topbar">
              <div class="area-breadcrumb">
                <a href="/app/areas">Areas</a>
                <Icon name="chevronRight" size={14} />
                <span>{currentArea().name}</span>
              </div>
              <div class="area-detail-actions">
                <button type="button" onClick={openAreaEditor}>
                  <Icon name="edit" size={17} /> Edit Area
                </button>
                <a href={`/app/areas/${areaId()}/calendar`}>
                  <Icon name="calendar" size={17} /> Calendar
                </a>
                <Button
                  variant="primary"
                  onClick={() => panel.createItem({ area: areaId() })}
                >
                  <Icon name="plus" size={18} /> New Item
                </Button>
              </div>
            </header>

            <Show when={error()}>
              {(message) => <Notice tone="error">{message()}</Notice>}
            </Show>

            <section
              class="area-summary"
              style={{ "--_area-color": currentArea().color }}
            >
              <div class="area-summary-art">
                <i />
                <b />
                <Icon
                  name={currentArea().icon as IconName}
                  size={46}
                  strokeWidth={1.35}
                />
              </div>
              <div class="area-summary-copy">
                <h1>{currentArea().name}</h1>
                <p>
                  {currentArea().description ||
                    "A focused home for everything connected to this part of life."}
                </p>
              </div>
              <div class="area-summary-total">
                <strong>{allAreaItems().length}</strong>
                <span>Total Items</span>
              </div>
            </section>

            <div class="area-toolbar">
              <label>
                <Icon name="search" size={17} />
                <input
                  value={search()}
                  placeholder="Search this Area…"
                  onInput={(event) => setSearch(event.currentTarget.value)}
                />
              </label>
              <Show when={personal()}>
                <div
                  class="area-type-tabs"
                  role="group"
                  aria-label="Area layout"
                >
                  <button
                    class={{ active: !board() }}
                    aria-pressed={board() ? "false" : "true"}
                    onClick={() => setLayout("list")}
                  >
                    List
                  </button>
                  <button
                    class={{ active: board() }}
                    aria-pressed={board() ? "true" : "false"}
                    onClick={() => setLayout("board")}
                  >
                    Task board
                  </button>
                </div>
              </Show>
              <Show when={!board()}>
                <div class="area-type-tabs">
                  <For each={types}>
                    {(value) => (
                      <button
                        class={{ active: type() === value }}
                        onClick={() => setType(value)}
                      >
                        {value}
                      </button>
                    )}
                  </For>
                </div>
              </Show>
            </div>

            <Show
              when={!board()}
              fallback={
                <AreaBoard
                  areaId={areaId()}
                  rows={allAreaItems()}
                  query={search()}
                  clearQuery={() => setSearch("")}
                />
              }
            >
              <ItemTableHeader />
              <Show
                when={topLevelItems().length > 0}
                fallback={
                  <AreaEmpty
                    filtered={!!search() || type() !== "All"}
                    onCreate={() => panel.createItem({ area: areaId() })}
                  />
                }
              >
                <div class="area-product-list">
                  <For each={topLevelItems()} keyed={items.key}>
                    {(item) => {
                      const children = () => items.childrenOf(item()._id);
                      return (
                        <section
                          data-motion-key={items.key(item())}
                          class="area-family"
                        >
                          <ItemTableRow
                            item={item()}
                            childCount={children().length}
                            expanded={expanded().has(item()._id)}
                            onToggleExpanded={() => toggleExpanded(item()._id)}
                            onOpen={open}
                            onToggleTask={toggleTask}
                          />
                          <Show when={expanded().has(item()._id)}>
                            <div class="area-children">
                              <For each={children()} keyed={items.key}>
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
                </div>
              </Show>
            </Show>
          </>
        )}
      </Show>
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

function AreaEmpty(props: { filtered: boolean; onCreate: () => void }) {
  return (
    <EmptyState
      icon={props.filtered ? "search" : "list"}
      title={props.filtered ? "No matching Items" : "Nothing here yet"}
      text={
        props.filtered
          ? "Try another search or Item type."
          : "Add the first Item you want to keep in view inside this Area."
      }
    >
      <Show when={!props.filtered}>
        <Button variant="primary" onClick={props.onCreate}>
          Create an Item
        </Button>
      </Show>
    </EmptyState>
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
