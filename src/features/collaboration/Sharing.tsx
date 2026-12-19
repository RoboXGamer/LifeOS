import { PendingRegion } from "../../components/ui";
import { RetainedShow } from "../../components/ui";
import { createSignal, Errored, For, Loading, Show } from "solid-js";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { createMutation, createQuery, toError } from "../../convex";
import { useItems } from "../items/context";
import { useWorkspaces } from "../workspaces/context";
import {
  Card,
  Feedback,
  field,
  useClock,
  useOperation,
  WorkspaceDialog,
  WorkspaceEmpty,
} from "./ui";
import { Icon } from "../../Icon";

type Period = "day" | "week" | "month" | "all";
export function Sharing(props: {
  workspaceId: Id<"workspaces">;
  summaryOnly?: boolean;
}) {
  const workspaces = useWorkspaces();
  const operations = useOperation();
  const now = useClock();
  const [period, setPeriod] = createSignal<Period>("week");
  const progress = createQuery(api.sharing.progress, () => ({
    workspaceId: props.workspaceId,
    period: period(),
    now: now(),
  }));
  const grant = createMutation(api.sharing.setProgressGrant);
  const ownSource = () => progress()?.find((row) => row.ownSource)?.ownSource;
  const ownHistory = () => progress()?.some((row) => row.ownHistory) ?? false;
  const [draftSource, setDraftSource] = createSignal<string>();
  const [draftHistory, setDraftHistory] = createSignal<boolean>();
  return (
    <>
      <Show when={!props.summaryOnly}>
        <TaskSharing workspaceId={props.workspaceId} />
      </Show>
      <Card title="Personal progress">
        <div class="collab-actions">
          <For each={["day", "week", "month", "all"] as const}>
            {(entry) => (
              <button
                type="button"
                aria-pressed={period() === entry ? "true" : "false"}
                onClick={() => setPeriod(entry)}
              >
                {entry === "all"
                  ? "All time"
                  : entry[0].toUpperCase() + entry.slice(1)}
              </button>
            )}
          </For>
        </div>
        <p class="collab-muted">
          {period() === "all"
            ? "Active Tasks, including undated Tasks."
            : "Tasks due in the period and currently done."}
        </p>
        <For
          each={progress() ?? []}
          keyed={(row) => row.profileId}
          fallback={<p>Nobody has opted into progress sharing.</p>}
        >
          {(row) => (
            <div data-motion-key={row().profileId} class="collab-row">
              <strong>{row().name}</strong>
              <span>
                {row().total
                  ? `${row().done}/${row().total} completed · ${row().total - row().done} remaining · ${Math.round((row().done / row().total) * 100)}%`
                  : "No tasks added"}
              </span>
            </div>
          )}
        </For>
        <Show when={!props.summaryOnly}>
          <Feedback operations={operations} />
          <details>
            <summary>Manage my visibility</summary>
            <form
              class="collab-form"
              onSubmit={operations.submit(
                (data) =>
                  grant({
                    workspaceId: props.workspaceId,
                    sourceWorkspaceId:
                      (field(data, "source") as Id<"workspaces">) || undefined,
                    shareHistory: data.has("history"),
                  }),
                false,
              )}
            >
              <label>
                Share task totals from
                <select
                  name="source"
                  value={draftSource() ?? ownSource() ?? ""}
                  onChange={(event) =>
                    setDraftSource(event.currentTarget.value)
                  }
                >
                  <option value="">Private</option>
                  <For
                    each={workspaces.state.workspaces.filter(
                      (row) => !row.shared && row.role === "owner",
                    )}
                    keyed={(row) => row.id}
                  >
                    {(row) => <option value={row().id}>{row().name}</option>}
                  </For>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  name="history"
                  checked={draftHistory() ?? ownHistory()}
                  onChange={(event) =>
                    setDraftHistory(event.currentTarget.checked)
                  }
                />{" "}
                Also share recent completion history
              </label>
              <button disabled={operations.pending()}>Save visibility</button>
            </form>
          </details>
          <ProgressHistory workspaceId={props.workspaceId} />
        </Show>
      </Card>
    </>
  );
}

function ProgressHistory(props: { workspaceId: Id<"workspaces"> }) {
  const [open, setOpen] = createSignal(false);
  const now = useClock();
  const history = createQuery(api.sharing.history, () =>
    open() ? { workspaceId: props.workspaceId, now: now() } : "skip",
  );
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Shared completion history</summary>
      <p class="collab-muted">
        Tasks marked done in the last 14 days, from the time completion history
        was introduced.
      </p>
      <For
        each={history() ?? []}
        keyed={(entry) => entry.profileId}
        fallback={<p>No shared history yet.</p>}
      >
        {(entry) => (
          <div data-motion-key={entry().profileId} class="collab-row">
            <strong>{entry().name}</strong>
            <span>
              {entry()
                .days.map((day) => `${day.date}: ${day.count}`)
                .join(" · ") || "No recorded completions"}
              {entry().limited ? " · Most recent 500 changes" : ""}
            </span>
          </div>
        )}
      </For>
    </details>
  );
}

type Selection = {
  workspaceId: Id<"workspaces">;
  sourceWorkspaceId: Id<"workspaces">;
  itemIds?: Id<"items">[];
  sourceAreaId?: Id<"areas">;
  sourceTagId?: Id<"tags">;
  includeChildren: boolean;
  includeDescription: boolean;
  includeDate: boolean;
};

function TaskSharing(props: { workspaceId: Id<"workspaces"> }) {
  const workspaces = useWorkspaces();
  const items = useItems();
  const [source, setSource] = createSignal("");
  const [scope, setScope] = createSignal<"tasks" | "area" | "tag">("tasks");
  const [open, setOpen] = createSignal(false);
  const [selection, setSelection] = createSignal<Selection>();
  const [selectionError, setSelectionError] = createSignal("");
  const [shared, setShared] = createSignal(false);
  const operations = useOperation();
  const links = createQuery(api.sharing.links, () => ({
    workspaceId: props.workspaceId,
  }));
  const unlink = createMutation(api.sharing.unlink);
  const privateItems = createQuery(api.items.list, () =>
    source() ? { workspaceId: source() as Id<"workspaces"> } : "skip",
  );
  const privateAreas = createQuery(api.areas.list, () =>
    source() ? { workspaceId: source() as Id<"workspaces"> } : "skip",
  );
  const privateTags = createQuery(api.tags.list, () =>
    source() ? { workspaceId: source() as Id<"workspaces"> } : "skip",
  );
  const startSharing = () => {
    const personal = workspaces.state.workspaces.filter(
      (workspace) => !workspace.shared && workspace.role === "owner",
    );
    setSource(personal.length === 1 ? personal[0].id : "");
    setScope("tasks");
    setSelection(undefined);
    setSelectionError("");
    setShared(false);
    setOpen(true);
  };

  return (
    <section class="space-surface">
      <header class="space-section-head">
        <div>
          <h3>Shared personal tasks</h3>
          <p>Choose which tasks and details to share with this workspace.</p>
        </div>
        <button type="button" class="primary-action" onClick={startSharing}>
          <Icon name="share" size={16} /> Share tasks
        </button>
      </header>
      <RetainedShow when={open()}>
        <WorkspaceDialog
          title={
            selection() ? "Review what will be shared" : "Choose tasks to share"
          }
          onClose={() => setOpen(false)}
        >
          <form
            class="space-form"
            hidden={!!selection()}
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const sourceAreaId =
                (field(data, "area") as Id<"areas">) || undefined;
              const sourceTagId =
                (field(data, "tag") as Id<"tags">) || undefined;
              const itemIds = data.getAll("task").map(String) as Id<"items">[];
              if (
                !source() ||
                [sourceAreaId, sourceTagId, itemIds.length].filter(Boolean)
                  .length !== 1
              ) {
                setSelectionError(
                  "Choose a private Workspace and select Tasks, one Area, or one tag.",
                );
                return;
              }
              setSelectionError("");
              setSelection({
                workspaceId: props.workspaceId,
                sourceWorkspaceId: source() as Id<"workspaces">,
                itemIds,
                sourceAreaId,
                sourceTagId,
                includeChildren: data.has("children"),
                includeDescription: data.has("description"),
                includeDate: data.has("dates"),
              });
            }}
          >
            <label>
              From your workspace
              <select
                required
                value={source()}
                onChange={(event) => setSource(event.currentTarget.value)}
              >
                <option value="">Choose a personal workspace</option>
                <For
                  each={workspaces.state.workspaces.filter(
                    (row) => !row.shared && row.role === "owner",
                  )}
                  keyed={(row) => row.id}
                >
                  {(row) => <option value={row().id}>{row().name}</option>}
                </For>
              </select>
            </label>
            <Show when={source()}>
              <label>
                Choose by
                <select
                  value={scope()}
                  onChange={(event) =>
                    setScope(
                      event.currentTarget.value as "tasks" | "area" | "tag",
                    )
                  }
                >
                  <option value="tasks">Individual tasks</option>
                  <option value="area">Area</option>
                  <option value="tag">Tag</option>
                </select>
              </label>
              <Show when={scope() === "tag"}>
                <label>
                  Tag
                  <select name="tag" required>
                    <option value="">Choose a tag</option>
                    <For each={privateTags() ?? []} keyed={(tag) => tag._id}>
                      {(tag) => <option value={tag()._id}>{tag().name}</option>}
                    </For>
                  </select>
                </label>
              </Show>
              <Show when={scope() === "area"}>
                <label>
                  Area
                  <select name="area" required>
                    <option value="">Choose an area</option>
                    <For each={privateAreas() ?? []} keyed={(area) => area._id}>
                      {(area) => (
                        <option value={area()._id}>{area().name}</option>
                      )}
                    </For>
                  </select>
                </label>
              </Show>
              <Show when={scope() === "tasks"}>
                <fieldset class="space-assignee-picker">
                  <legend>Tasks</legend>
                  <For
                    each={(privateItems() ?? []).filter(
                      (item) =>
                        item.workspaceId === source() && item.type === "Task",
                    )}
                    keyed={(item) => item._id}
                    fallback={
                      <p class="collab-muted">No tasks in this workspace.</p>
                    }
                  >
                    {(item) => (
                      <label>
                        <input type="checkbox" name="task" value={item()._id} />{" "}
                        {item().title}
                      </label>
                    )}
                  </For>
                </fieldset>
              </Show>
              <details class="space-comment-extra">
                <summary>Choose which details to include</summary>
                <label class="space-check">
                  <input type="checkbox" name="children" /> Include child Tasks
                </label>
                <label class="space-check">
                  <input type="checkbox" name="description" /> Include
                  descriptions
                </label>
                <label class="space-check">
                  <input type="checkbox" name="dates" /> Include due dates
                </label>
              </details>
            </Show>
            <footer>
              <button type="button" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button class="primary-action" type="submit" disabled={!source()}>
                Review tasks
              </button>
            </footer>
          </form>
          <Show when={selectionError()}>
            <p class="collab-error" role="alert">
              {selectionError()}
            </p>
          </Show>
          <Show when={selection()} keyed>
            {(request) => (
              <Errored
                fallback={(error) => (
                  <p class="collab-error" role="alert">
                    {toError(error()).message}
                  </p>
                )}
              >
                <Loading fallback={<PendingRegion />}>
                  <TransferPreview
                    request={request}
                    areas={items
                      .areas()
                      .filter((area) => area.workspaceId === props.workspaceId)}
                    onDone={() => {
                      setOpen(false);
                      setSelection(undefined);
                      setShared(true);
                    }}
                    onBack={() => setSelection(undefined)}
                  />
                </Loading>
              </Errored>
            )}
          </Show>
        </WorkspaceDialog>
      </RetainedShow>
      <Show when={shared()}>
        <p class="collab-notice" role="status">
          Tasks shared.{" "}
          <a href="/app/collaboration?section=tasks">Open workspace tasks</a>
        </p>
      </Show>
      <Feedback operations={operations} />
      <For
        each={links() ?? []}
        keyed={(entry) => entry.id}
        fallback={
          <WorkspaceEmpty
            icon="share"
            title="No linked tasks"
            text="Linked tasks appear here. Tasks you copy or move appear in the workspace task list."
          />
        }
      >
        {(entry) => (
          <div data-motion-key={entry().id} class="space-directory-row">
            <span class="space-tile-icon">
              <Icon name="checkSquare" size={18} />
            </span>
            <div>
              <strong>{entry().title}</strong>{" "}
              <small>
                Shared by {entry().by}
                {entry().dueDate ? " · " + entry().dueDate : ""}
              </small>
              <Show when={entry().description}>
                <p>{entry().description}</p>
              </Show>
            </div>
            <Show
              when={
                entry().mine || workspaces.activeWorkspace()?.role === "owner"
              }
            >
              <button
                type="button"
                disabled={operations.pending()}
                onClick={() =>
                  void operations.run(
                    () =>
                      unlink({
                        workspaceId: props.workspaceId,
                        shareId: entry().id,
                      }),
                    "Sharing ended",
                  )
                }
              >
                Unlink
              </button>
            </Show>
          </div>
        )}
      </For>
    </section>
  );
}

function TransferPreview(props: {
  request: Selection;
  areas: { _id: Id<"areas">; name: string }[];
  onDone: () => void;
  onBack: () => void;
}) {
  const preview = createQuery(api.sharing.preview, () => props.request);
  const apply = createMutation(api.sharing.apply);
  const operations = useOperation();
  const [mode, setMode] = createSignal<"copy" | "link" | "move">("copy");
  const requestId = crypto.randomUUID();
  return (
    <>
      <p>
        {preview()?.length ?? 0} {preview()?.length === 1 ? "task" : "tasks"}{" "}
        from your personal workspace
      </p>
      <For each={preview() ?? []} keyed={(item) => item.id}>
        {(item) => (
          <div data-motion-key={item().id} class="collab-row">
            <span>
              <strong>{item().title}</strong> {item().dueDate}
              <Show when={item().description}>
                <p>{item().description}</p>
              </Show>
            </span>
            <Show when={item().duplicate}>
              <small>Same title exists in this Workspace</small>
            </Show>
          </div>
        )}
      </For>
      <Feedback operations={operations} />
      <form
        class="space-form"
        onSubmit={operations.submit(async (data) => {
          await apply({
            ...props.request,
            requestId,
            mode: mode(),
            destinationAreaId:
              (field(data, "destination") as Id<"areas">) || undefined,
            includeTags: data.has("tags"),
            allowDuplicates: data.has("duplicates"),
            confirmed: (preview() ?? []).map(({ id, updatedAt }) => ({
              id,
              updatedAt,
            })),
          });
          props.onDone();
        }, false)}
      >
        <label>
          Sharing mode
          <select
            value={mode()}
            onChange={(event) =>
              setMode(event.currentTarget.value as "copy" | "link" | "move")
            }
          >
            <option value="copy">Copy tasks into this workspace</option>
            <option value="link">Share a live, read-only view</option>
            <option value="move">Move tasks into this workspace</option>
          </select>
        </label>
        <Show when={mode() !== "link"}>
          <label>
            Destination Area
            <select name="destination">
              <option value="">Unfiled shared Tasks</option>
              <For each={props.areas} keyed={(area) => area._id}>
                {(area) => <option value={area()._id}>{area().name}</option>}
              </For>
            </select>
          </label>
          <label class="space-check">
            <input type="checkbox" name="tags" /> Copy tag names
          </label>
          <Show when={preview()?.some((row) => row.duplicate)}>
            <label class="space-check">
              <input type="checkbox" name="duplicates" required /> Allow
              matching titles
            </label>
          </Show>
        </Show>
        <p class="collab-muted">
          {mode() === "link"
            ? "A Read-only view follows the private original until unlinked."
            : "The resulting Tasks belong to this Workspace."}
        </p>
        <Show when={mode() === "move"}>
          <p class="collab-muted">
            Unselected child tasks stay private. Moved tasks start unassigned.
            Only the selected fields are transferred.
          </p>
          <label class="space-check">
            <input type="checkbox" required /> I want to move these tasks out of
            my personal workspace
          </label>
        </Show>
        <footer>
          <button
            type="button"
            disabled={operations.pending()}
            onClick={props.onBack}
          >
            Back
          </button>
          <button
            class="primary-action"
            disabled={operations.pending() || !preview()?.length}
          >
            {mode() === "copy"
              ? "Copy tasks"
              : mode() === "link"
                ? "Share links"
                : "Move tasks"}
          </button>
        </footer>
      </form>
    </>
  );
}
