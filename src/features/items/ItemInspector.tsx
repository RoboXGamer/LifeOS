import {
  For,
  Loading,
  lazy,
  Show,
  createEffect,
  createSignal,
  flush,
  onSettled,
  untrack,
  type Accessor,
  type Element,
} from "solid-js";
import { useBeforeLeave } from "@solidjs/router";
import { Icon, type IconName } from "../../Icon";
import {
  Badge,
  IconButton,
  Notice,
  LoadingRegion,
  PendingRegion,
  Skeleton,
  RetainedShow,
} from "../../components/ui";
import {
  useItems,
  type ItemInput,
  type ItemType,
  type ItemView,
} from "./context";
import { useItemPanelRoute } from "./routing";
import { SidePanel } from "../../components/ui/SidePanel";
import { itemIcon, itemStatusLabel, priorityLabel } from "./types";
import { useWorkspaces } from "../workspaces/context";
import { api } from "../../../convex/_generated/api";
import { createQuery } from "../../convex";
import { TaskAssignments, TaskAssistant } from "../collaboration/TaskDetails";
import { ItemFiles } from "../collaboration/TeamTools";
import { ScheduleItemDialog } from "../collaboration/WorkspaceCalendar";
import "../../pages/Collaboration.css";
import "./ItemInspector.css";
import { itemInput } from "./board";
import { ItemEditor } from "./ItemEditor";
import { ItemHistory } from "./ItemHistory";
import { ItemLinks } from "./ItemLinks";
const NotePreview = lazy(() => import("./NotePreview"));

import { createRetained } from "../../components/ui/motion/presence";



export function ItemInspector(props: { docked: boolean }) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const visible = () =>
    panel.search().mode === "create" || !!panel.search().item;
  const [wide, setWide] = createSignal(false);
  const [dirty, setDirty] = createSignal(false);
  useBeforeLeave((event) => {
    if (!dirty() || event.defaultPrevented) return;
    event.preventDefault();
    if (
      window.confirm(
        "Discard your unsaved changes? Choose Cancel to keep editing.",
      )
    ) {
      setDirty(false);
      event.retry(true);
    }
  });
  onSettled(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const workspaceChange = (event: Event) => {
      if (!visible()) return;
      if (
        dirty() &&
        !window.confirm(
          "Discard your unsaved changes? Choose Cancel to keep editing.",
        )
      ) {
        event.preventDefault();
        return;
      }
      setDirty(false);
      flush();
      panel.close();
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("lifeos:before-workspace-change", workspaceChange);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener(
        "lifeos:before-workspace-change",
        workspaceChange,
      );
    };
  });
  const { collapsed, setCollapsed } = panel;
  const retained = createRetained(
    () => (visible() ? { ...panel.search() } : undefined),
    "panel",
  );
  const search = () => retained.value() ?? {};
  const selected = () => items.itemById(search().item);
  createEffect(
    () => [panel.search().item, panel.search().mode, props.docked] as const,
    () => {
      setCollapsed(false);
    },
  );
  createEffect(
    () => retained.present() && props.docked,
    (available) => {
      if (!available) setWide(false);
    },
  );
  const mode = () =>
    search().mode ??
    (selected()?.archived ? ("archived" as const) : ("view" as const));
  let returnFocus: HTMLElement | null = null;
  let wasVisible = false;

  createEffect(visible, (open) => {
    if (open && !wasVisible) {
      returnFocus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      queueMicrotask(() => {
        if (!visible() || mode() === "create" || mode() === "edit") return;
        document
          .querySelector<HTMLButtonElement>(
            '.item-inspector button[aria-label="Close inspector"]',
          )
          ?.focus();
      });
    } else if (!open && wasVisible) {
      queueMicrotask(() => {
        if (returnFocus?.isConnected) returnFocus.focus();
        returnFocus = null;
      });
    }
    wasVisible = open;
  });

  createEffect(mode, (next, previous) => {
    if (previous !== "edit" || next === "edit" || !visible()) return;
    queueMicrotask(() => {
      document
        .querySelector<HTMLButtonElement>(".item-inspector [data-edit-item]")
        ?.focus({ preventScroll: true });
    });
  });

  onSettled(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        visible() &&
        props.docked &&
        !document.querySelector(".ui-dialog-content") &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "o"
      ) {
        event.preventDefault();
        if (!event.repeat) {
          setCollapsed(false);
          setWide((v) => !v);
        }
      }
      if (
        event.key === "Escape" &&
        visible() &&
        !collapsed() &&
        !event.defaultPrevented &&
        !document.querySelector(
          "dialog[open],.ui-dialog-content,.workspace-popover,.action-menu,.area-popover,:popover-open",
        )
      )
        panel.close();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  });

  return (
    <SidePanel
      id="item-inspector"
      side="right"
      label={mode() === "create" ? "Create Item" : "Item details"}
      open={visible()}
      docked={props.docked}
      expanded={props.docked && wide()}
      collapsed={collapsed()}
      onCollapse={setCollapsed}
      onDismiss={panel.close}
    >
      <Show when={retained.present()}>
        <Show when={props.docked}>
          <IconButton
            class="expand-item"
            label={wide() ? "Dock inspector" : "Expand inspector"}
            title={
              (wide() ? "Dock inspector" : "Expand inspector") + " (Ctrl / ⌘ O)"
            }
            aria-keyshortcuts="Control+O Meta+O"
            onClick={() => setWide((v) => !v)}
          >
            <Icon name={wide() ? "shrink" : "expand"} size={16} />
          </IconButton>
        </Show>
        <Loading fallback={<PendingRegion variant="panel" count={1} />}>
          <LoadingRegion
            ready={items.ready()}
            fallback={<Skeleton decorative variant="panel" />}
          >
            <Show
              when={mode() === "create"}
              fallback={
                <Show
                  when={selected()}
                  fallback={
                    <InspectorUnavailable
                      onClose={panel.close}
                      onClearError={items.clearError}
                      error={items.error}
                    />
                  }
                >
                  {(item) => (
                    <Show
                      when={mode() === "edit"}
                      fallback={
                        <ItemViewPanel
                          item={item}
                          onClose={panel.close}
                          onEdit={() =>
                            panel.update(
                              { item: item()._id, mode: "edit" },
                              true,
                            )
                          }
                        />
                      }
                    >
                      <ItemForm
                        setDirty={setDirty}
                        dirty={dirty}
                        title="Edit Item"
                        item={item}
                        initialAreaId={() =>
                          panel.search().area ?? item().areaId ?? undefined
                        }
                        initialParentId={() => item().parentId ?? undefined}
                        initialDueDate={() => item().dueDate}
                        onClose={() => {
                          setDirty(false);
                          flush();
                          panel.update(
                            {
                              item: item()._id,
                              mode: item().archived ? "archived" : "view",
                            },
                            true,
                          );
                        }}
                        onSave={(input) => items.updateItem(item()._id, input)}
                        onSaved={() => {
                          panel.update(
                            { item: item()._id, mode: "view" },
                            true,
                          );
                        }}
                      />
                    </Show>
                  )}
                </Show>
              }
            >
              <ItemForm
                setDirty={setDirty}
                dirty={dirty}
                title={
                  search().parent
                    ? "Add child Item"
                    : search().type === "Event"
                      ? "New event"
                      : "Create an Item"
                }
                initialAreaId={() => search().area}
                initialParentId={() => search().parent}
                initialDueDate={() => search().date}
                initialType={() =>
                  panel.search().type === "Event" ? "Event" : undefined
                }
                onClose={() => {
                  setDirty(false);
                  flush();
                  panel.close();
                }}
                onSave={items.createItem}
                onSaved={panel.close}
              />
            </Show>
          </LoadingRegion>
        </Loading>
      </Show>
    </SidePanel>
  );
}

function InspectorHeader(props: {
  eyebrow: string;
  title: string;
  icon: "plus" | "edit" | "inbox" | "archive";
  onClose: () => void;
}) {
  return (
    <header class="inspector-header">
      <div>
        <span>
          <Icon name={props.icon} size={18} />
        </span>
        <div>
          <small>{props.eyebrow}</small>
          <h2>{props.title}</h2>
        </div>
      </div>
      <IconButton label="Close inspector" onClick={props.onClose}>
        <Icon name="close" size={18} />
      </IconButton>
    </header>
  );
}

function ItemProperty(props: {
  icon: IconName;
  label: string;
  strong?: boolean;
  children: Element;
}) {
  return (
    <div class="item-property-row">
      <span class="item-property-icon">
        <Icon name={props.icon} size={17} strokeWidth={1.8} />
      </span>
      <span class="item-property-label">{props.label}</span>
      <span class={`item-property-value${props.strong ? " strong" : ""}`}>
        {props.children}
      </span>
    </div>
  );
}

function ItemForm(props: {
  setDirty: (dirty: boolean) => void;
  dirty: Accessor<boolean>;
  title: string;
  item?: Accessor<ItemView>;
  initialAreaId: () => string | undefined;
  initialParentId: () => string | undefined;
  initialDueDate: () => string | undefined;
  initialType?: () => ItemType | undefined;
  onClose: () => void;
  onSave: (input: ItemInput) => Promise<boolean>;
  onSaved: () => void;
}) {
  const items = useItems();
  const workspace = useWorkspaces();
  const initial = untrack(() => props.item?.());
  const cancel = () => {
    if (!props.dirty() || window.confirm("Discard your unsaved changes? Choose Cancel to keep editing.")) props.onClose();
  };
  return (
    <>
      <InspectorHeader
        eyebrow={props.item ? "Item details" : "New capture"}
        title={props.title}
        icon={props.item ? "edit" : "plus"}
        onClose={cancel}
      />
      <ItemEditor
        initial={initial ? itemInput(initial) : undefined}
        initialAreaId={items.itemById(props.initialParentId())?.areaId ?? props.initialAreaId()}
        initialParentId={props.initialParentId()}
        initialDueDate={props.initialDueDate()}
        initialType={props.initialType?.()}
        shared={workspace.activeWorkspace()?.shared}
        hasChildren={initial && items.childrenOf(initial._id).length > 0}
        areas={items.areas()}
        parents={items.activeItems.filter(item => item.parentId === null && item._id !== initial?._id)}
        tags={items.tags()}
        error={items.error()}
        clearError={items.clearError}
        setDirty={props.setDirty}
        onSave={props.onSave}
        onSaved={props.onSaved}
        onCancel={cancel}
      />
    </>
  );
}

function ItemViewPanel(props: {
  item: Accessor<ItemView>;
  onClose: () => void;
  onEdit: () => void;
}) {
  const items = useItems();
  const workspace = useWorkspaces();
  const panel = useItemPanelRoute();
  const item = props.item;
  const shared = () =>
    workspace.activeWorkspace()?.shared &&
    workspace.activeWorkspace()?.id === item().workspaceId;
  const [privateNotes, setPrivateNotes] = createSignal(false);
  const [historyId, setHistoryId] = createSignal<string>();
  const history = () => !shared() && historyId() === item()._id;
  const [copyState, setCopyState] = createSignal<{
    id: string;
    label: string;
  }>();
  const copyId = async () => {
    const id = item()._id;
    try {
      await navigator.clipboard.writeText(id);
      setCopyState({ id, label: "Copied" });
    } catch {
      setCopyState({ id, label: "Select ID to copy" });
    }
  };
  const area = () => items.areas().find((entry) => entry._id === item().areaId);
  const children = () => {
    const source = item().archived ? items.archivedItems : items.activeItems;
    return source.filter((entry) => entry.parentId === item()._id);
  };

  return (
    <>
      <InspectorHeader
        eyebrow={item().archived ? "Archived Item" : "Item details"}
        title={item().type ?? "Inbox Item"}
        icon={item().archived ? "archive" : "inbox"}
        onClose={props.onClose}
      />
      <div class="item-view">
        <Show when={items.error()}>
          {(message) => (
            <Notice tone="error" onDismiss={items.clearError}>
              {message()}
            </Notice>
          )}
        </Show>
        <Show when={!shared() && !item()._id.startsWith("temp-")}>
          <div class="area-type-tabs" role="group" aria-label="Item panel">
            <button
              class={{ active: !history() }}
              aria-pressed={history() ? "false" : "true"}
              onClick={() => setHistoryId(undefined)}
            >
              Details
            </button>
            <button
              class={{ active: history() }}
              aria-pressed={history() ? "true" : "false"}
              onClick={() => setHistoryId(item()._id)}
            >
              History
            </button>
          </div>
        </Show>
        <Show when={!history()} fallback={<ItemHistory item={item()} />}>
          <div class="item-view-title">
            <h3>{item().title}</h3>
            <Show when={shared() && !item().archived}>
              <button
                type="button"
                class="space-item-edit"
                data-edit-item=""
                onClick={props.onEdit}
              >
                <Icon name="edit" size={15} /> Edit
              </button>
            </Show>
          </div>

          <div class="item-property-grid">
            <Show when={!shared()}>
              <ItemProperty icon={itemIcon(item().type)} label="Type">
                {item().type ?? "Unsorted"}
              </ItemProperty>
            </Show>
            <Show when={area() || !shared()}>
              <ItemProperty icon="folder" label="Area">
                {area()?.name ?? "Inbox"}
              </ItemProperty>
            </Show>
            <Show when={itemStatusLabel(item()) || !shared()}>
              <ItemProperty icon="list" label="Status">
                <Badge
                  tone={
                    itemStatusLabel(item()) === "Done" ||
                    itemStatusLabel(item()) === "Spent" ||
                    itemStatusLabel(item()) === "Received"
                      ? "success"
                      : itemStatusLabel(item()) === "In Progress"
                        ? "brand"
                        : "neutral"
                  }
                >
                  {itemStatusLabel(item()) ?? "None"}
                </Badge>
              </ItemProperty>
            </Show>
            <Show when={item().priority !== undefined || !shared()}>
              <ItemProperty icon="flag" label="Priority">
                <Badge
                  tone={
                    priorityLabel(item().priority) === "High"
                      ? "danger"
                      : priorityLabel(item().priority) === "Medium"
                        ? "warning"
                        : priorityLabel(item().priority) === "Low"
                          ? "success"
                          : "neutral"
                  }
                >
                  {priorityLabel(item().priority) ?? "None"}
                </Badge>
              </ItemProperty>
            </Show>
            <Show when={item().dueDate}>
              {(date) => (
                <ItemProperty icon="calendar" label="Due Date" strong>
                  {new Date(date() + "T12:00:00").toLocaleDateString(
                    undefined,
                    {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    },
                  )}
                </ItemProperty>
              )}
            </Show>
            <Show when={item().amount !== undefined}>
              <ItemProperty icon="currency" label="Amount" strong>
                {item().amount?.toLocaleString()}
              </ItemProperty>
            </Show>
            <ItemProperty icon="calendar" label="Created">
              {new Date(item().createdAt).toLocaleString()}
            </ItemProperty>
            <Show when={item().completedAt}>
              {(timestamp) => (
                <ItemProperty icon="checkSquare" label="Completed">
                  {new Date(timestamp()).toLocaleString()}
                </ItemProperty>
              )}
            </Show>
          </div>
          <Show when={!item()._id.startsWith("temp-")}>
            <details class="item-id">
              <summary>Item ID</summary>
              <code>{item()._id}</code>
              <button type="button" class="space-item-edit" onClick={copyId}>
                {copyState()?.id === item()._id
                  ? copyState()?.label
                  : "Copy ID"}
              </button>
            </details>
          </Show>

          <Show when={item().tags.length > 0}>
            <div class="item-tag-list">
              <For each={item().tags}>{(tag) => <span>#{tag}</span>}</For>
            </div>
          </Show>

          <Show when={item().description}>
            <section class="item-description">
              <span>Description</span>
              <Loading fallback={<p>{item().description}</p>}>
                <NotePreview
                  text={item().description ?? ""}
                  change={
                    item().archived
                      ? undefined
                      : (text) =>
                          void items.updateItem(item()._id, {
                            ...itemInput(item()),
                            description: text,
                          })
                  }
                />
              </Loading>
            </section>
          </Show>
          <Show
            when={
              !shared() &&
              !item().archived &&
              !item()._id.startsWith("temp-") &&
              item()._id
            }
            keyed
          >
            <ItemLinks item={item()} />
          </Show>
          <Show when={item().referenceUrl}>
            {(url) => (
              <a
                class="space-reference"
                href={url()}
                target="_blank"
                rel="noreferrer"
              >
                Open reference link
              </a>
            )}
          </Show>

          <Show when={shared() && !item().archived && item()._id} keyed>
            {(_id) => <SharedItemDetails item={item()} />}
          </Show>
          <Show when={!shared() && !item().archived}>
            <details
              class="space-item-section"
              onToggle={(event) => setPrivateNotes(event.currentTarget.open)}
            >
              <summary>Notes and files</summary>
              <Show when={privateNotes() && item()._id} keyed>
                {(id) => (
                  <ItemFiles workspaceId={item().workspaceId} itemId={id} />
                )}
              </Show>
            </details>
          </Show>

          <Show when={!item().archived}>
            <section class="item-children">
              <header>
                <div>
                  <span>Related</span>
                  <strong>Child Items</strong>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    panel.createItem({
                      area: item().areaId ?? undefined,
                      parent: item()._id,
                    })
                  }
                >
                  <Icon name="plus" size={15} />
                  Add
                </button>
              </header>
              <For
                each={children()}
                fallback={<p>No child Items yet.</p>}
                keyed={items.key}
              >
                {(child) => (
                  <button
                    type="button"
                    class="child-item"
                    onClick={() => panel.openItem(child()._id)}
                  >
                    <Icon name={itemIcon(child().type)} size={16} />
                    <span>{child().title}</span>
                    <Icon name="chevronRight" size={15} />
                  </button>
                )}
              </For>
            </section>
          </Show>

          <footer class="item-view-actions">
            <Show when={!item().archived && !shared()}>
              <button type="button" data-edit-item="" onClick={props.onEdit}>
                <Icon name="edit" size={16} />
                Edit
              </button>
            </Show>
            <Show when={workspace.activeWorkspace()?.role === "owner"}>
              <button
                type="button"
                class={item().archived ? "restore-action" : "archive-action"}
                onClick={async () => {
                  const archived = !item().archived;
                  const saved = await items.setArchived(item()._id, archived);
                  if (saved) {
                    panel.update(
                      {
                        item: item()._id,
                        mode: archived ? "archived" : "view",
                      },
                      true,
                    );
                  }
                }}
              >
                <Icon
                  name={item().archived ? "sparkle" : "archive"}
                  size={16}
                />
                {item().archived ? "Restore" : "Archive"}
              </button>
            </Show>
          </footer>
        </Show>
      </div>
    </>
  );
}

function SharedItemDetails(props: { item: ItemView }) {
  const team = createQuery(api.collaboration.overview, () => ({
    workspaceId: props.item.workspaceId,
  }));
  const [scheduling, setScheduling] = createSignal(false);
  return (
    <Show when={team()}>
      {(view) => (
        <>
          <div class="space-item-section space-schedule-action">
            <button type="button" onClick={() => setScheduling(true)}>
              <Icon name="calendar" size={16} />{" "}
              {props.item.dueDate ? "Change schedule" : "Add to calendar"}
            </button>
          </div>
          <RetainedShow when={scheduling()}>
            <ScheduleItemDialog
              item={props.item}
              team={view()}
              onClose={() => setScheduling(false)}
            />
          </RetainedShow>
          <Show when={props.item.type === "Task"}>
            <TaskAssignments item={props.item} team={view()} />
          </Show>
          <ItemFiles
            workspaceId={props.item.workspaceId}
            itemId={props.item._id}
            members={view().members}
          />
          <Show when={props.item.type === "Task"}>
            <TaskAssistant item={props.item} />
          </Show>
        </>
      )}
    </Show>
  );
}

function InspectorUnavailable(props: {
  error: Accessor<string | null>;
  onClearError: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <InspectorHeader
        eyebrow="Item unavailable"
        title="Nothing to inspect"
        icon="inbox"
        onClose={props.onClose}
      />
      <div class="inspector-unavailable">
        <span>
          <Icon name="inbox" size={28} />
        </span>
        <h3>This Item is no longer here.</h3>
        <p>
          {props.error() ?? "It may have moved, archived, or been removed."}
        </p>
        <button
          type="button"
          onClick={() => {
            props.onClearError();
            props.onClose();
          }}
        >
          Close inspector
        </button>
      </div>
    </>
  );
}
