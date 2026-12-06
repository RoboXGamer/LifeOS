import { createSignal, Errored, For, Loading, Show } from "solid-js";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { createMutation, createQuery, toError } from "../../convex";
import { useItems } from "../items/context";
import { useWorkspaces } from "../workspaces/context";
import { Card, Feedback, field, useClock, useOperation } from "./ui";

type Period = "day" | "week" | "month" | "all";
export function Sharing(props: {
  workspaceId: Id<"workspaces">;
  summaryOnly?: boolean;
}) {
  const workspaces = useWorkspaces();
  const operations = useOperation();
  const now = useClock();
  const [period, setPeriod] = createSignal<Period>("week");
  const progress = createQuery(
    api.sharing.progress,
    () => ({ workspaceId: props.workspaceId, period: period(), now: now() }),
    { initialValue: [] },
  );
  const grant = createMutation(api.sharing.setProgressGrant);
  const ownSource = () => progress()?.find((row) => row.ownSource)?.ownSource;
  const ownHistory = () => progress()?.some((row) => row.ownHistory) ?? false;
  const [draftSource, setDraftSource] = createSignal<string>();
  const [draftHistory, setDraftHistory] = createSignal<boolean>();
  return (
    <>
      <Card title="Personal progress">
        <div class="collab-actions">
          <For each={["day", "week", "month", "all"] as const}>
            {(entry) => (
              <button
                type="button"
                aria-pressed={period() === entry ? "true" : "false"}
                onClick={() => setPeriod(entry)}
              >
                {entry === "all" ? "All time" : entry}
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
            <div class="collab-row">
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
              Share my totals from
              <select
                name="source"
                value={draftSource() ?? ownSource() ?? ""}
                onChange={(event) => setDraftSource(event.currentTarget.value)}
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
          <ProgressHistory workspaceId={props.workspaceId} />
        </Show>
      </Card>
      <Show when={!props.summaryOnly}>
        <TaskSharing workspaceId={props.workspaceId} />
      </Show>
    </>
  );
}

function ProgressHistory(props: { workspaceId: Id<"workspaces"> }) {
  const [open, setOpen] = createSignal(false);
  const now = useClock();
  const history = createQuery(
    api.sharing.history,
    () => (open() ? { workspaceId: props.workspaceId, now: now() } : "skip"),
    { initialValue: [] },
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
          <div class="collab-row">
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
  const [selection, setSelection] = createSignal<Selection>();
  const [selectionError, setSelectionError] = createSignal("");
  const operations = useOperation();
  const links = createQuery(
    api.sharing.links,
    () => ({ workspaceId: props.workspaceId }),
    { initialValue: [] },
  );
  const unlink = createMutation(api.sharing.unlink);
  const privateItems = createQuery(
    api.items.list,
    () => (source() ? { workspaceId: source() as Id<"workspaces"> } : "skip"),
    { initialValue: [] },
  );
  const privateAreas = createQuery(
    api.areas.list,
    () => (source() ? { workspaceId: source() as Id<"workspaces"> } : "skip"),
    { initialValue: [] },
  );
  const privateTags = createQuery(
    api.tags.list,
    () => (source() ? { workspaceId: source() as Id<"workspaces"> } : "skip"),
    { initialValue: [] },
  );

  return (
    <div class="collab-grid">
      <Card title="Share Tasks">
        <form
          class="collab-form"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const sourceAreaId =
              (field(data, "area") as Id<"areas">) || undefined;
            const sourceTagId = (field(data, "tag") as Id<"tags">) || undefined;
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
          onChange={() => setSelection(undefined)}
        >
          <label>
            Private Workspace
            <select
              required
              value={source()}
              onChange={(event) => setSource(event.currentTarget.value)}
            >
              <option value="">Choose a Workspace</option>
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
            Entire tag
            <select name="tag">
              <option value="">No tag selected</option>
              <For each={privateTags() ?? []} keyed={(tag) => tag._id}>
                {(tag) => <option value={tag()._id}>{tag().name}</option>}
              </For>
            </select>
          </label>
          <label>
            Entire Area
            <select name="area">
              <option value="">Select individual Tasks below</option>
              <For each={privateAreas() ?? []} keyed={(area) => area._id}>
                {(area) => <option value={area()._id}>{area().name}</option>}
              </For>
            </select>
          </label>
          <Show when={source()}>
            <fieldset>
              <legend>Individual Tasks</legend>
              <For
                each={(privateItems() ?? []).filter(
                  (item) =>
                    item.workspaceId === source() && item.type === "Task",
                )}
                keyed={(item) => item._id}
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
          <label>
            <input type="checkbox" name="children" /> Include child Tasks
          </label>
          <label>
            <input type="checkbox" name="description" /> Include descriptions
          </label>
          <label>
            <input type="checkbox" name="dates" /> Include due dates
          </label>
          <button type="submit">Preview</button>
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
              <Loading fallback={<p>Preparing preview…</p>}>
                <TransferPreview
                  request={request}
                  areas={items
                    .areas()
                    .filter((area) => area.workspaceId === props.workspaceId)}
                  onDone={() => setSelection(undefined)}
                />
              </Loading>
            </Errored>
          )}
        </Show>
      </Card>
      <Card title="Linked Tasks">
        <Feedback operations={operations} />
        <For
          each={links() ?? []}
          keyed={(entry) => entry.id}
          fallback={<p>No linked Tasks.</p>}
        >
          {(entry) => (
            <div class="collab-row">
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
      </Card>
    </div>
  );
}

function TransferPreview(props: {
  request: Selection;
  areas: { _id: Id<"areas">; name: string }[];
  onDone: () => void;
}) {
  const preview = createQuery(api.sharing.preview, () => props.request);
  const apply = createMutation(api.sharing.apply);
  const operations = useOperation();
  const [mode, setMode] = createSignal<"copy" | "link" | "move">("copy");
  const requestId = crypto.randomUUID();
  return (
    <>
      <h4>Preview</h4>
      <For each={preview() ?? []} keyed={(item) => item.id}>
        {(item) => (
          <div class="collab-row">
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
        class="collab-form"
        onSubmit={operations.submit(async (data) => {
          if (
            mode() === "move" &&
            !window.confirm(
              "Transfer these Tasks to the shared Workspace? Unselected child Items stay private. Moved Tasks start unassigned.",
            )
          )
            return;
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
            <option value="copy">Copy</option>
            <option value="link">Link</option>
            <option value="move">Move</option>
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
          <label>
            <input type="checkbox" name="tags" /> Copy tag names
          </label>
          <Show when={preview()?.some((row) => row.duplicate)}>
            <label>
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
            Include existing descriptions, dates, and tags to preserve them
            during a Move.
          </p>
        </Show>
        <button
          class="primary-action"
          disabled={operations.pending() || !preview()?.length}
        >
          Confirm {mode()}
        </button>
      </form>
    </>
  );
}
