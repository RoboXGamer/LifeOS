import {
  For,
  Loading,
  lazy,
  Show,
  createEffect,
  createSignal,
  onSettled,
  untrack,
  type Accessor,
  type Element,
} from "solid-js";
import type { Id } from "../../../convex/_generated/dataModel";
import { Icon, type IconName } from "../../Icon";
import {
  Badge,
  Button,
  Field,
  IconButton,
  Notice,
  LoadingRegion,
  PendingRegion,
  Skeleton,
  RetainedShow,
} from "../../components/ui";
import {
  useItems,
  type FinancialState,
  type ItemInput,
  type ItemPriority,
  type ItemStatus,
  type ItemType,
  type ItemView,
} from "./context";
import { useItemPanelRoute } from "./routing";
import { trapTabKey } from "./focus";
import { itemIcon, itemStatusLabel, itemTypes, priorityLabel } from "./types";
import { useWorkspaces } from "../workspaces/context";
import { api } from "../../../convex/_generated/api";
import { createQuery } from "../../convex";
import { TaskAssignments, TaskAssistant } from "../collaboration/TaskDetails";
import { ItemFiles } from "../collaboration/TeamTools";
import { ScheduleItemDialog } from "../collaboration/WorkspaceCalendar";
import "../../pages/Collaboration.css";
import "./ItemInspector.css";
import { itemInput } from "./board";
import { ItemHistory } from "./ItemHistory";
const NotePreview = lazy(() => import("./NotePreview"));

import {
  createPresence,
  createRetained,
} from "../../components/ui/motion/presence";

const statuses: ItemStatus[] = ["Todo", "In Progress", "Done"];

export function ItemInspector(props: {
  docked: boolean;
  onPresenceChange?: (present: boolean) => void;
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const visible = () =>
    panel.search().mode === "create" || !!panel.search().item;
  const presence = createPresence(visible);
  const retained = createRetained(() =>
    visible() ? { ...panel.search() } : undefined,
  );
  const search = () => retained.value() ?? {};
  const selected = () => items.itemById(search().item);
  createEffect(presence.present, (shown) => {
    props.onPresenceChange?.(shown);
  });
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
      queueMicrotask(() =>
        document
          .querySelector<HTMLButtonElement>(
            '.item-inspector button[aria-label="Close inspector"]',
          )
          ?.focus(),
      );
    } else if (!open && wasVisible) {
      queueMicrotask(() => {
        if (returnFocus?.isConnected) returnFocus.focus();
        returnFocus = null;
      });
    }
    wasVisible = open;
  });

  onSettled(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        visible() &&
        !document.querySelector("dialog[open]")
      )
        panel.close();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  });

  return (
    <Show when={presence.present()}>
      <div
        class="item-inspector-backdrop"
        inert={!visible()}
        aria-hidden={visible() ? undefined : "true"}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) panel.close();
        }}
      >
        <aside
          class="item-inspector"
          ref={presence.ref}
          role={props.docked ? "complementary" : "dialog"}
          aria-modal={props.docked ? undefined : "true"}
          aria-label={mode() === "create" ? "Create Item" : "Item details"}
          onKeyDown={(event) => {
            if (!props.docked) trapTabKey(event);
          }}
        >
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
                          title="Edit Item"
                          item={item}
                          initialAreaId={() =>
                            panel.search().area ?? item().areaId ?? undefined
                          }
                          initialParentId={() => item().parentId ?? undefined}
                          initialDueDate={() => item().dueDate}
                          onClose={() =>
                            panel.update(
                              {
                                item: item()._id,
                                mode: item().archived ? "archived" : "view",
                              },
                              true,
                            )
                          }
                          onSave={(input) =>
                            items.updateItem(item()._id, input)
                          }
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
                  onClose={panel.close}
                  onSave={items.createItem}
                  onSaved={panel.close}
                />
              </Show>
            </LoadingRegion>
          </Loading>
        </aside>
      </div>
    </Show>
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
  const initial = untrack(() => props.item?.());
  const workspace = useWorkspaces();
  const shared = () => workspace.activeWorkspace()?.shared === true;
  const contextualParent = () =>
    items.itemById(props.initialParentId()) ?? undefined;
  const [title, setTitle] = createSignal(initial?.title ?? "");
  const [type, setType] = createSignal<ItemType | null>(
    initial?.type ??
      untrack(() => props.initialType?.() ?? (shared() ? "Task" : null)),
  );
  const initialAreaId = untrack(
    () =>
      initial?.areaId ??
      contextualParent()?.areaId ??
      props.initialAreaId() ??
      "",
  );
  const initialParentId = untrack(
    () => initial?.parentId ?? props.initialParentId() ?? "",
  );
  const initialDueDate = untrack(
    () => initial?.dueDate ?? props.initialDueDate() ?? "",
  );
  const [areaId, setAreaId] = createSignal<string>(initialAreaId);
  const [status, setStatus] = createSignal<ItemStatus>(
    initial?.status ?? "Todo",
  );
  const [priority, setPriority] = createSignal<string>(
    initial?.priority?.toString() ?? "",
  );
  const [dueDate, setDueDate] = createSignal(initialDueDate);
  const [amount, setAmount] = createSignal(initial?.amount?.toString() ?? "");
  const [financialState, setFinancialState] = createSignal<FinancialState>(
    initial?.financialState ??
      (initial?.type === "Income" ? "Expected" : "Planned"),
  );
  const [description, setDescription] = createSignal(
    initial?.description ?? "",
  );
  const [parentId, setParentId] = createSignal(initialParentId);
  const [tags, setTags] = createSignal(initial?.tags.join(", ") ?? "");
  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const hasChildren = () =>
    initial ? items.childrenOf(initial._id).length > 0 : false;
  const possibleParents = () =>
    items.activeItems.filter(
      (item) =>
        item.parentId === null &&
        item._id !== initial?._id &&
        item.areaId === (areaId() || null),
    );
  const moneyType = () => type() === "Expense" || type() === "Income";

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const cleanTitle = title().trim();
    if (!cleanTitle) {
      setFormError("Give this Item a title.");
      return;
    }
    if (areaId() && !type()) {
      setFormError("Choose an Item type before assigning an Area.");
      return;
    }
    setFormError(null);
    setSaving(true);
    const saved = await props.onSave({
      title: cleanTitle,
      areaId: (areaId() || null) as Id<"areas"> | null,
      type: type(),
      status: type() === "Task" ? status() : null,
      priority: priority() ? (Number(priority()) as ItemPriority) : null,
      dueDate: dueDate() || null,
      amount: moneyType() && amount() ? Number(amount()) : null,
      financialState: moneyType()
        ? type() === "Expense"
          ? financialState() === "Spent"
            ? "Spent"
            : "Planned"
          : financialState() === "Received"
            ? "Received"
            : "Expected"
        : null,
      description: description().trim() || null,
      parentId: (parentId() || null) as Id<"items"> | null,
      tags: tags()
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    });
    setSaving(false);
    if (saved) props.onSaved();
  };

  return (
    <>
      <InspectorHeader
        eyebrow={props.item ? "Item details" : "New capture"}
        title={props.title}
        icon={props.item ? "edit" : "plus"}
        onClose={props.onClose}
      />
      <form class="item-form" onSubmit={submit}>
        <Show when={formError() ?? items.error()}>
          {(message) => (
            <Notice
              tone="error"
              onDismiss={() => {
                setFormError(null);
                items.clearError();
              }}
            >
              {message()}
            </Notice>
          )}
        </Show>

        <Field label="Title">
          <input
            class="ui-input ui-input--title"
            value={title()}
            maxlength="200"
            placeholder="What needs your attention?"
            autofocus
            required
            onInput={(event) => setTitle(event.currentTarget.value)}
          />
        </Field>

        <div class="item-form-grid">
          <Field label="Type">
            <select
              class="ui-input"
              value={type() ?? ""}
              onInput={(event) => {
                const nextType = (event.currentTarget.value ||
                  null) as ItemType | null;
                setType(nextType);
                if (nextType === "Expense") setFinancialState("Planned");
                if (nextType === "Income") setFinancialState("Expected");
              }}
            >
              <Show when={!shared()}>
                <option value="">Unsorted</option>
              </Show>
              <For
                each={
                  shared()
                    ? itemTypes.filter(
                        (type) => type !== "Expense" && type !== "Income",
                      )
                    : itemTypes
                }
              >
                {(itemType) => <option value={itemType}>{itemType}</option>}
              </For>
            </select>
          </Field>
          <Field label="Area">
            <select
              class="ui-input"
              value={areaId()}
              onInput={(event) => {
                const nextAreaId = event.currentTarget.value;
                setAreaId(nextAreaId);
                if (!nextAreaId) setParentId("");
              }}
            >
              <option value="">
                {shared() ? "Unfiled shared Item" : "Inbox"}
              </option>
              <For each={items.areas()}>
                {(area) => <option value={area._id}>{area.name}</option>}
              </For>
            </select>
          </Field>
        </div>
        <Show when={initial?.type && type() !== initial.type}>
          <p class="field-note">
            Changing type removes fields that the new type does not use when you
            save.
          </p>
        </Show>

        <Show when={type() === "Task"}>
          <div class="item-form-grid">
            <Show when={!shared()}>
              <Field label="Status">
                <select
                  class="ui-input"
                  value={status()}
                  onInput={(event) =>
                    setStatus(event.currentTarget.value as ItemStatus)
                  }
                >
                  <For each={statuses}>
                    {(itemStatus) => (
                      <option value={itemStatus}>{itemStatus}</option>
                    )}
                  </For>
                </select>
              </Field>
            </Show>
            <Field label="Priority">
              <select
                class="ui-input"
                value={priority()}
                onInput={(event) => setPriority(event.currentTarget.value)}
              >
                <option value="">None</option>
                <option value="1">High</option>
                <option value="2">Medium</option>
                <option value="3">Low</option>
              </select>
            </Field>
          </div>
        </Show>

        <Show when={moneyType()}>
          <div class="item-form-grid money-row">
            <Field label="Amount">
              <input
                class="ui-input"
                type="number"
                min="0"
                step="0.01"
                value={amount()}
                placeholder="0.00"
                onInput={(event) => setAmount(event.currentTarget.value)}
              />
            </Field>
            <Field label="Status">
              <select
                class="ui-input"
                value={financialState()}
                onInput={(event) =>
                  setFinancialState(event.currentTarget.value as FinancialState)
                }
              >
                <Show
                  when={type() === "Expense"}
                  fallback={
                    <>
                      <option value="Expected">Expected</option>
                      <option value="Received">Received</option>
                    </>
                  }
                >
                  <option value="Planned">Planned</option>
                  <option value="Spent">Spent</option>
                </Show>
              </select>
            </Field>
          </div>
        </Show>

        <div class="item-form-grid">
          <Field label="Due date">
            <input
              class="ui-input"
              type="date"
              value={dueDate()}
              onInput={(event) => setDueDate(event.currentTarget.value)}
            />
          </Field>
          <Field label="Parent">
            <select
              class="ui-input"
              value={parentId()}
              disabled={hasChildren() || !areaId()}
              onInput={(event) => {
                const nextParentId = event.currentTarget.value;
                setParentId(nextParentId);
                const parent = items.itemById(nextParentId);
                if (parent?.areaId) setAreaId(parent.areaId);
              }}
            >
              <option value="">None</option>
              <For each={possibleParents()}>
                {(parent) => <option value={parent._id}>{parent.title}</option>}
              </For>
            </select>
          </Field>
        </div>
        <Show when={hasChildren()}>
          <p class="field-note">
            This Item is a parent, so it cannot be nested under another Item.
          </p>
        </Show>

        <Field label="Tags" hint="Separate tags with commas.">
          <input
            class="ui-input item-tags-input"
            value={tags()}
            list="life-os-tags"
            placeholder="urgent, waiting, reference"
            onInput={(event) => setTags(event.currentTarget.value)}
          />
          <datalist id="life-os-tags">
            <For each={items.tags()}>
              {(tag) => <option value={tag.name} />}
            </For>
          </datalist>
        </Field>

        <Field label="Description">
          <textarea
            class="ui-input ui-textarea"
            rows="5"
            maxlength="5000"
            placeholder="Add context, notes, or the next useful detail."
            value={description()}
            onKeyDown={(event) => {
              if (
                !(event.ctrlKey || event.metaKey) ||
                event.altKey ||
                !["b", "i"].includes(event.key.toLowerCase())
              )
                return;
              event.preventDefault();
              const input = event.currentTarget;
              const mark = event.key.toLowerCase() === "b" ? "**" : "*";
              const start = input.selectionStart,
                end = input.selectionEnd;
              if (input.value.length + mark.length * 2 > input.maxLength)
                return;
              input.setRangeText(
                mark + input.value.slice(start, end) + mark,
                start,
                end,
              );
              input.setSelectionRange(start + mark.length, end + mark.length);
              setDescription(input.value);
            }}
            onInput={(event) => setDescription(event.currentTarget.value)}
          />
        </Field>

        <Show when={description().trim()}>
          <details class="note-draft">
            <summary>Markdown preview</summary>
            <Loading fallback={<p>Loading preview…</p>}>
              <NotePreview text={description()} change={setDescription} />
            </Loading>
          </details>
        </Show>
        <footer>
          <Button variant="secondary" type="button" onClick={props.onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={saving()}>
            {saving()
              ? "Saving…"
              : props.item
                ? "Save changes"
                : props.initialType?.() === "Event"
                  ? "Create event"
                  : "Create Item"}
          </Button>
        </footer>
      </form>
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
        <div class="item-view-title">
          <h3>{item().title}</h3>
          <Show when={shared() && !item().archived}>
            <button
              type="button"
              class="space-item-edit"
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
                {new Date(date() + "T12:00:00").toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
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
              {copyState()?.id === item()._id ? copyState()?.label : "Copy ID"}
            </button>
          </details>
        </Show>

        <Show when={!shared() && !item()._id.startsWith("temp-")}>
          <ItemHistory item={item()} />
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
            <button type="button" onClick={props.onEdit}>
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
              <Icon name={item().archived ? "sparkle" : "archive"} size={16} />
              {item().archived ? "Restore" : "Archive"}
            </button>
          </Show>
        </footer>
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
