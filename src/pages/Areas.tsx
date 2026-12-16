import {
  Errored,
  For,
  Loading,
  Show,
  action,
  createEffect,
  createOptimisticStore,
  createSignal,
  untrack,
  until,
} from "solid-js";
import { nanoid } from "nanoid";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { api } from "../../convex/_generated/api";
import { Icon, type IconName } from "../Icon";
import {
  Button,
  Field,
  Modal,
  Notice,
  LoadingRegion,
  PendingRegion,
  createInlineCreate,
} from "../components/ui";
import { createMutation, createQuery, toError } from "../convex";
import { useWorkspaces } from "../features/workspaces/context";
import { useItems, type ItemInput } from "../features/items/context";
import { useItemPanelRoute } from "../features/items/routing";
import "./Areas.css";

const areaIcons: IconName[] = [
  "folder",
  "graduation",
  "briefcase",
  "chart",
  "user",
  "heart",
  "heartPulse",
  "book",
  "monitor",
  "leaf",
];
const areaColors = [
  "#5a45e5",
  "#2f7dd3",
  "#13a06a",
  "#e29724",
  "#e0526d",
  "#8b55ce",
  "#168f99",
  "#d06736",
];

export interface AreaInput {
  name: string;
  description?: string;
  icon: string;
  color: string;
}

import { createIdentity } from "../features/optimisticIdentity";

export default function Areas() {
  const workspaces = useWorkspaces();
  const items = useItems();
  const panel = useItemPanelRoute();
  const [view, setView] = createSignal<"grid" | "list">("grid");
  const [error, setError] = createSignal<string | null>(null);

  const activeWorkspaceId = () => workspaces.state.activeWorkspaceId;
  const areaSource = createQuery(
    api.areas.list,
    () => {
      const workspaceId = activeWorkspaceId();
      return workspaceId ? { workspaceId } : "skip";
    },
    { initialValue: [] },
  );
  const [rawAreas, setAreas] = createOptimisticStore<Doc<"areas">[]>(
    () => areaSource() ?? [],
    [],
    { key: "_id" },
  );
  const identity = createIdentity<Doc<"areas">>(
    () => activeWorkspaceId() ?? "",
    (row) => row._id,
  );
  const areas = () =>
    identity.rows(
      rawAreas.filter((row) => row.workspaceId === activeWorkspaceId()),
    );
  const createAreaMutation = createMutation(api.areas.create);
  const archiveAreaMutation = createMutation(api.areas.setArchived);

  const recordFailure = (reason: unknown) => setError(toError(reason).message);

  const createArea = action(function* (input: AreaInput) {
    const workspaceId = activeWorkspaceId();
    if (!workspaceId) return false;
    setError(null);
    const now = Date.now();
    const tempId = `temp-${nanoid()}` as Id<"areas">;
    identity.begin(tempId, rawAreas);
    setAreas((draft) => {
      draft.push({
        _id: tempId,
        _creationTime: now,
        workspaceId,
        name: input.name,
        description: input.description,
        icon: input.icon,
        color: input.color,
        archived: false,
        createdAt: now,
        updatedAt: now,
      });
    });
    try {
      const createdId = yield createAreaMutation({ workspaceId, ...input });
      identity.resolve(tempId, createdId);
      try {
        yield until(
          () =>
            workspaceId !== activeWorkspaceId() ||
            (areaSource() ?? []).some((entry) => entry._id === createdId),
          { timeout: 10_000 },
        );
      } catch {
        // Confirmation timed out; the live subscription still lands the row.
      }
      return true;
    } catch (reason) {
      identity.reject(tempId);
      recordFailure(reason);
      return false;
    }
  });

  const archiveArea = action(function* (areaId: Id<"areas">) {
    setError(null);
    setAreas((draft) => draft.filter((item) => item._id !== areaId));
    try {
      yield archiveAreaMutation({ areaId, archived: true });
    } catch (reason) {
      recordFailure(reason);
    }
  });

  const inlineCreate = createInlineCreate(async (name) =>
    createArea({ name, icon: "folder", color: areaColors[0] }),
  );
  const moveInboxItem = (itemId: string, areaId: Id<"areas">) => {
    const item = items.itemById(itemId);
    if (!item || item.areaId !== null) return;
    if (!item.type) {
      panel.update({ item: item._id, mode: "edit", area: areaId });
      return;
    }
    const input: ItemInput = {
      title: item.title,
      areaId,
      type: item.type,
      status: item.status ?? null,
      priority: item.priority ?? null,
      dueDate: item.dueDate ?? null,
      amount: item.amount ?? null,
      financialState: item.financialState ?? null,
      description: item.description ?? null,
      parentId: item.parentId,
      tags: item.tags,
    };
    void items.updateItem(item._id, input);
  };

  return (
    <section class="areas-page">
      <header class="areas-header">
        <h2>Areas</h2>
        <div class="areas-header-actions">
          <div class="area-view-toggle" role="group" aria-label="Area view">
            <button
              type="button"
              class={{ active: view() === "grid" }}
              aria-label="Grid view"
              title="Grid view"
              onClick={() => setView("grid")}
            >
              <Icon name="grid" size={16} />
            </button>
            <button
              type="button"
              class={{ active: view() === "list" }}
              aria-label="List view"
              title="List view"
              onClick={() => setView("list")}
            >
              <Icon name="list" size={16} />
            </button>
          </div>
        </div>
      </header>

      <Show when={error()}>
        {(message) => (
          <Notice tone="error" onDismiss={() => setError(null)}>
            {message()}
          </Notice>
        )}
      </Show>

      <Errored
        fallback={(reason) => <Notice tone="error">{String(reason)}</Notice>}
      >
        <Loading fallback={<PendingRegion variant="card" count={3} />}>
          <LoadingRegion
            ready={areaSource.ready()}
            fallback={<AreasSkeleton />}
          >
            <div class={["areas-grid", `view-${view()}`]}>
              <For each={areas()} keyed={identity.key}>
                {(area) => (
                  <article
                    class="area-item"
                    data-motion-key={identity.key(area())}
                    style={{ "--_deco-color": area().color }}
                    onDragOver={(event) => {
                      if (
                        event.dataTransfer?.types.includes(
                          "application/x-lifeos-item",
                        )
                      ) {
                        event.preventDefault();
                        if (event.dataTransfer)
                          event.dataTransfer.dropEffect = "move";
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const itemId = event.dataTransfer?.getData(
                        "application/x-lifeos-item",
                      );
                      if (itemId && !area()._id.startsWith("temp-"))
                        moveInboxItem(itemId, area()._id);
                    }}
                  >
                    <a
                      class="area-card-link"
                      href={`/app/areas/${area()._id}`}
                      aria-label={`Open ${area().name}`}
                      aria-disabled={
                        area()._id.startsWith("temp-") ? "true" : undefined
                      }
                      onClick={(event) => {
                        if (area()._id.startsWith("temp-"))
                          event.preventDefault();
                      }}
                    />
                    <div class="deco">
                      <div class="deco-blobs">
                        <span class="shape shape-a" />
                        <span class="shape shape-b" />
                      </div>
                      <Icon
                        name={area().icon as IconName}
                        size={40}
                        strokeWidth={1.3}
                      />
                    </div>
                    <div class="area-title">
                      <h3>{area().name}</h3>
                      <div class="area-actions">
                        <button
                          type="button"
                          aria-label={`Archive ${area().name}`}
                          disabled={
                            area()._id.startsWith("temp-") ||
                            workspaces.activeWorkspace()?.role !== "owner"
                          }
                          onClick={() => archiveArea(area()._id)}
                        >
                          <Icon name="archive" size={16} />
                        </button>
                      </div>
                    </div>
                  </article>
                )}
              </For>
              <Show
                when={inlineCreate.open()}
                fallback={
                  <button
                    type="button"
                    ref={inlineCreate.addButtonRef}
                    class="area-add-card"
                    aria-label="Create a new Area"
                    onClick={inlineCreate.openCreate}
                  >
                    <Icon name="plus" size={28} />
                  </button>
                }
              >
                <form
                  class="area-item area-inline-create"
                  style={{ "--_deco-color": areaColors[0] }}
                  onSubmit={inlineCreate.submit}
                  onKeyDown={inlineCreate.onKeyDown}
                >
                  <div class="deco">
                    <div class="deco-blobs">
                      <span class="shape shape-a" />
                      <span class="shape shape-b" />
                    </div>
                    <Icon name="folder" size={40} strokeWidth={1.3} />
                  </div>
                  <div class="area-title">
                    <input
                      ref={inlineCreate.inputRef}
                      value={inlineCreate.name()}
                      maxlength="80"
                      aria-label="New Area name"
                      onBlur={inlineCreate.onBlur}
                      onInput={(event) =>
                        inlineCreate.setName(event.currentTarget.value)
                      }
                    />
                  </div>
                </form>
              </Show>
            </div>
          </LoadingRegion>
        </Loading>
      </Errored>
    </section>
  );
}

export function AreaEditor(props: {
  area: Doc<"areas"> | null;
  open: boolean;
  onClose: () => void;
  onSave: (input: AreaInput) => void;
}) {
  const initialArea = untrack(() => props.area);
  const [name, setName] = createSignal(initialArea?.name ?? "");
  const [icon, setIcon] = createSignal<IconName>(
    (initialArea?.icon as IconName) ?? "folder",
  );
  const [color, setColor] = createSignal(initialArea?.color ?? areaColors[0]);
  createEffect(
    () => props.open,
    (open) => {
      if (!open) return;
      const current = untrack(() => props.area);
      setName(current?.name ?? "");
      setIcon((current?.icon as IconName) ?? "folder");
      setColor(current?.color ?? areaColors[0]);
    },
  );
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    props.onSave({
      name: data.get("name")?.toString().trim() ?? "",
      description: data.get("description")?.toString().trim() || undefined,
      icon: data.get("icon")?.toString() ?? "folder",
      color: data.get("color")?.toString() ?? "#5a45e5",
    });
  };

  return (
    <Modal
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
      title="Edit Area"
      icon="edit"
      showCloseButton
      class="ui-dialog-content--wide"
    >
      <form class="ui-dialog__form area-editor-form" onSubmit={submit}>
        <div
          class="area-edit-preview"
          style={{ "--_deco-color": color() }}
          aria-hidden="true"
        >
          <div class="area-edit-preview__deco">
            <Icon name={icon()} size={40} strokeWidth={1.3} />
          </div>
          <div class="area-edit-preview__title">
            <span>{name().trim() || "Unnamed Area"}</span>
          </div>
        </div>
        <Field label="Name">
          <input
            class="ui-input"
            name="name"
            value={name()}
            maxlength="80"
            autofocus
            required
            onInput={(event) => setName(event.currentTarget.value)}
          />
        </Field>
        <Field label="Description">
          <textarea
            class="ui-input ui-textarea"
            name="description"
            rows="3"
            maxlength="5000"
            placeholder="What belongs here?"
          >
            {props.area?.description ?? ""}
          </textarea>
        </Field>
        <fieldset class="area-choice-field">
          <legend>Icon</legend>
          <input type="hidden" name="icon" value={icon()} />
          <div class="area-icon-grid">
            <For each={areaIcons}>
              {(choice) => (
                <button
                  type="button"
                  class={{ active: icon() === choice }}
                  aria-label={`Use ${choice} icon`}
                  onClick={() => setIcon(choice)}
                >
                  <Icon name={choice} size={18} />
                </button>
              )}
            </For>
          </div>
        </fieldset>
        <fieldset class="area-choice-field">
          <legend>Color</legend>
          <input type="hidden" name="color" value={color()} />
          <div class="area-color-grid">
            <For each={areaColors}>
              {(choice) => (
                <button
                  type="button"
                  class={{ active: color() === choice }}
                  aria-label={`Use color ${choice}`}
                  style={{ "--_choice": choice }}
                  onClick={() => setColor(choice)}
                />
              )}
            </For>
            <label class="custom-area-color">
              <span>Custom</span>
              <input
                type="color"
                value={color()}
                onInput={(event) => setColor(event.currentTarget.value)}
              />
            </label>
          </div>
        </fieldset>
        <footer>
          <Button variant="secondary" type="button" onClick={props.onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save changes
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

function AreasSkeleton() {
  return (
    <div class="areas-grid" aria-hidden="true">
      <For each={[1, 2, 3]}>
        {() => <div class="ui-skeleton ui-skeleton--card" aria-hidden="true" />}
      </For>
    </div>
  );
}
