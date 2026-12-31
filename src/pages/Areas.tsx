import {
  Errored,
  For,
  Loading,
  Show,
  action,
  createOptimisticStore,
  createMemo,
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
import { createMutation, createQuery, userError } from "../convex";
import { useWorkspaces } from "../features/workspaces/context";
import { reviewLabel, useReviewClock } from "../features/AreaReview";
import { AreaArtwork, AreaCard, AreaViewToggle } from "../features/AreaCard";
import { FailedCaptures } from "../components/ui/failedCaptures";
import {
  ordered,
  reorder,
  readAreaOrder,
  saveAreaOrder,
} from "../features/areaOrder";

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
  const now = useReviewClock();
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
  const [order, setOrder] = createSignal(readAreaOrder());
  const areas = createMemo(() =>
    ordered(
      identity.rows(
        rawAreas.filter((row) => row.workspaceId === activeWorkspaceId()),
      ),
      order(),
    ),
  );
  const [dragged, setDragged] = createSignal("");
  const [dropTarget, setDropTarget] = createSignal("");
  const [announcement, announce] = createSignal("");
  const sortable = createMemo(
    () => areas().length > 1 && !areas().some((a) => a._id.startsWith("temp-")),
  );
  const clearDrag = () => {
    setDragged("");
    setDropTarget("");
  };
  const moveArea = (id: string, to: string) => {
    const rows = areas();
    const row = rows.find((a) => a._id === id);
    const index = rows.findIndex((a) => a._id === to);
    if (!sortable() || !row || index < 0 || id === to) return;
    const next = reorder(
      order(),
      rows.map((a) => a._id),
      id,
      to,
    );
    setOrder(next);
    saveAreaOrder(next);
    announce(
      row.name + " moved to position " + (index + 1) + " of " + rows.length,
    );
  };

  const createAreaMutation = createMutation(api.areas.create);
  const archiveAreaMutation = createMutation(api.areas.setArchived);

  const recordFailure = (reason: unknown) => setError(userError(reason, "Could not save this Area. Check your connection and try again."));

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
    () => activeWorkspaceId() ?? "", "areas",
  );

  return (
    <section class="areas-page">
      <FailedCaptures queue={inlineCreate.failures} scope={() => activeWorkspaceId() ?? ""} label={(name) => name} retry={inlineCreate.retry} />
      <header class="areas-header">
        <h2>Areas</h2>
        <Show when={areas().length > 0}>
          <div class="areas-header-actions">
            <AreaViewToggle view={view()} onChange={setView} />
          </div>
        </Show>
      </header>

      <Show when={error()}>
        {(message) => (
          <Notice tone="error" onDismiss={() => setError(null)}>
            {message()}
          </Notice>
        )}
      </Show>

      <Errored
        fallback={() => <Notice tone="error">Could not load Areas. Check your connection and try again.</Notice>}
      >
        <Loading fallback={<PendingRegion variant="card" count={3} />}>
          <LoadingRegion
            ready={areaSource.ready()}
            fallback={<AreasSkeleton />}
          >
            <span class="ui-sr-only" role="status">
              {announcement()}
            </span>
            <div class={["areas-grid", `view-${view()}`]}>
              <For each={areas()} keyed={identity.key}>
                {(area, index) => (
                  <AreaCard
                    id={area()._id}
                    motionKey={identity.key(area())}
                    href={`/app/areas/${area()._id}`}
                    name={area().name}
                    reviewStatus={
                      workspaces.activeWorkspace()?.shared === false
                        ? reviewLabel(area(), now())
                        : undefined
                    }
                    icon={area().icon as IconName}
                    color={area().color}
                    pending={area()._id.startsWith("temp-")}
                    target={dropTarget() === area()._id}
                    moving={dragged() === area()._id}
                    onArchive={workspaces.activeWorkspace()?.role === "owner" ? () => archiveArea(area()._id) : undefined}
                    first={index() === 0}
                    last={index() === areas().length - 1}
                    onMove={sortable() ? (step) => {
                      const next = areas()[index() + step];
                      if (next) moveArea(area()._id, next._id);
                    } : undefined}
                    onDragOver={(event) => {
                      if (!dragged() || dragged() === area()._id) return;
                      event.preventDefault();
                      if (event.dataTransfer)
                        event.dataTransfer.dropEffect = "move";
                      setDropTarget(area()._id);
                    }}
                    onDragLeave={(event) => {
                      if (
                        !event.currentTarget.contains(
                          event.relatedTarget as Node | null,
                        ) &&
                        dropTarget() === area()._id
                      )
                        setDropTarget("");
                    }}
                    onDrop={(event) => {
                      const id = dragged();
                      if (
                        !id ||
                        event.dataTransfer?.getData(
                          "application/x-lifeos-area",
                        ) !== id
                      )
                        return;
                      event.preventDefault();
                      moveArea(id, area()._id);
                      clearDrag();
                    }}
                    onDragStart={(event) => {
                      if (!event.dataTransfer || !sortable()) return;
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData(
                        "application/x-lifeos-area",
                        area()._id,
                      );
                      setDragged(area()._id);
                    }}
                    onDragEnd={clearDrag}
                  />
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
                  <AreaArtwork icon="folder" />
                  <div class="area-title">
                    <input
                      ref={inlineCreate.inputRef}
                      value={inlineCreate.name()}
                      maxlength="80"
                      aria-label="New Area name"
                      placeholder="Area name"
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
  // Read the saved values only on open so subscription updates preserve edits.
  const [name, setName] = createSignal<string>((previous = "") =>
    props.open ? untrack(() => props.area?.name ?? "") : previous,
  );
  const [icon, setIcon] = createSignal<IconName>((previous = "folder") =>
    props.open
      ? untrack(() => (props.area?.icon as IconName) ?? "folder")
      : previous,
  );
  const [color, setColor] = createSignal<string>((previous = areaColors[0]) =>
    props.open ? untrack(() => props.area?.color ?? areaColors[0]) : previous,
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
                  aria-pressed={icon() === choice ? "true" : "false"}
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
                  aria-pressed={color() === choice ? "true" : "false"}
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
