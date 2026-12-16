import { RetainedShow } from "../../components/ui";
import { createSignal, For, Show } from "solid-js";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { createConvexAction, createMutation, createQuery } from "../../convex";
import type { ItemView } from "../items/context";
import { Icon } from "../../Icon";
import {
  Feedback,
  field,
  MemberAvatar,
  useOperation,
  WorkspaceDialog,
  type Member,
  type Team,
} from "./ui";

export function AssigneePicker(props: {
  members: Member[];
  selected: Id<"profiles">[];
  completed?: Id<"profiles">[];
  onChange: (ids: Id<"profiles">[]) => void;
}) {
  return (
    <fieldset class="space-assignee-picker">
      <legend>Assignees</legend>
      <For each={props.members} keyed={(member) => member.profileId}>
        {(member) => (
          <label>
            <input
              type="checkbox"
              checked={
                props.selected.includes(member().profileId) ||
                props.completed?.includes(member().profileId)
              }
              disabled={props.completed?.includes(member().profileId)}
              onChange={(event) => {
                const id = member().profileId;
                props.onChange(
                  event.currentTarget.checked
                    ? [...props.selected, id]
                    : props.selected.filter((entry) => entry !== id),
                );
              }}
            />
            <MemberAvatar
              name={member().name}
              color={member().color}
              size="small"
            />
            @{member().name}
            <Show when={props.completed?.includes(member().profileId)}>
              <small>Complete</small>
            </Show>
          </label>
        )}
      </For>
    </fieldset>
  );
}

export function TaskAssignments(props: { item: ItemView; team: Team }) {
  const operations = useOperation();
  const editing = useOperation();
  const assignments = createQuery(api.collaboration.assignments, () => ({
    workspaceId: props.item.workspaceId,
  }));
  const assign = createMutation(api.collaboration.assign);
  const complete = createMutation(api.items.setTaskDone);
  const reopen = createMutation(api.collaboration.reopen);
  const resolve = createMutation(api.collaboration.resolveVacancy);
  const [draft, setDraft] = createSignal<Id<"profiles">[]>();
  const [vacancy, setVacancy] = createSignal<Id<"taskAssignments">>();
  const rows = () =>
    (assignments() ?? []).filter(
      (entry) => entry.itemId === props.item._id && entry.state !== "waived",
    );
  const activeRows = () => rows().filter((entry) => entry.state !== "vacant");
  const canManage = () => props.team.role !== "member";
  const myPending = () =>
    rows().some(
      (entry) => entry.state === "pending" && entry.profileId === props.team.me,
    );
  const member = (id: Id<"profiles">) =>
    props.team.members.find((entry) => entry.profileId === id);
  const finishPart = () =>
    void operations.run(
      () => complete({ itemId: props.item._id, done: true }),
      "Your part is complete",
    );

  return (
    <section class="space-item-section" aria-label="Assignments">
      <header>
        <h4>Assignments</h4>
        <Show when={canManage() && props.item.status !== "Done"}>
          <button
            type="button"
            onClick={() =>
              setDraft(
                activeRows()
                  .filter((row) => member(row.profileId))
                  .map((row) => row.profileId),
              )
            }
          >
            {rows().length ? "Manage assignees" : "Assign people"}
          </button>
        </Show>
      </header>
      <Feedback operations={operations} />
      <Show when={myPending()}>
        <div class="space-your-part">
          <span>
            <strong>Assigned to you</strong>
            <small>
              {activeRows().length > 1
                ? "Mark your part done when you finish."
                : "Mark the task done when you finish."}
            </small>
          </span>
          <button
            type="button"
            class="primary-action"
            disabled={operations.pending()}
            onClick={finishPart}
          >
            <Icon name="checkSquare" size={16} />{" "}
            {activeRows().length > 1 ? "Complete my part" : "Mark done"}
          </button>
        </div>
      </Show>
      <Show when={rows().length > 1}>
        <p class="collab-muted">
          {rows().filter((row) => row.state === "done").length} of{" "}
          {rows().length} complete · Everyone finishes their own part
        </p>
      </Show>
      <For
        each={rows()}
        keyed={(row) => row._id}
        fallback={<p class="collab-muted">Nobody is assigned yet.</p>}
      >
        {(row) => (
          <div data-motion-key={row()._id} class="space-assignment-row">
            <MemberAvatar
              name={member(row().profileId)?.name ?? "Former member"}
              color={member(row().profileId)?.color}
              size="small"
            />
            <span>
              <strong>
                {member(row().profileId)?.name ?? "Former member"}
                {row().profileId === props.team.me ? " (you)" : ""}
              </strong>
              <small>
                {row().state === "vacant"
                  ? "Needs reassignment"
                  : row().state === "done"
                    ? "Complete"
                    : "To do"}
              </small>
            </span>
            <Show
              when={
                row().state === "done" &&
                member(row().profileId) &&
                (canManage() || row().profileId === props.team.me)
              }
            >
              <button
                type="button"
                disabled={operations.pending()}
                onClick={() =>
                  void operations.run(
                    () =>
                      reopen({
                        itemId: props.item._id,
                        profileId: row().profileId,
                      }),
                    "Assignment reopened",
                  )
                }
              >
                Reopen
              </button>
            </Show>
            <Show when={row().state === "vacant" && canManage()}>
              <button type="button" onClick={() => setVacancy(row()._id)}>
                Resolve
              </button>
            </Show>
          </div>
        )}
      </For>
      <RetainedShow when={draft()}>
        {(retainedDraft) => (
          <>
            <WorkspaceDialog
              title="Assign people"
              pending={editing.pending()}
              onClose={() => setDraft(undefined)}
            >
              <p>
                Each person marks their own part done. The task is complete once
                everyone finishes.
              </p>
              <Feedback operations={editing} />
              <form
                class="space-form"
                onSubmit={editing.submit(
                  async () => {
                    const profiles = draft() ?? [];
                    await assign({
                      itemId: props.item._id,
                      profiles,
                      mode:
                        profiles.length === 1 &&
                        rows().every(
                          (row) =>
                            row.state === "pending" ||
                            row.profileId === profiles[0],
                        )
                          ? "single"
                          : "all",
                    });
                    setDraft(undefined);
                  },
                  false,
                  "",
                )}
              >
                <AssigneePicker
                  members={props.team.members}
                  selected={retainedDraft()}
                  completed={activeRows()
                    .filter((row) => row.state === "done")
                    .map((row) => row.profileId)}
                  onChange={setDraft}
                />
                <footer>
                  <button
                    type="button"
                    disabled={editing.pending()}
                    onClick={() => setDraft(undefined)}
                  >
                    Cancel
                  </button>
                  <button class="primary-action" disabled={editing.pending()}>
                    Save assignees
                  </button>
                </footer>
              </form>
            </WorkspaceDialog>
          </>
        )}
      </RetainedShow>
      <RetainedShow when={vacancy()} keyed>
        {(id) => (
          <WorkspaceDialog
            title="Resolve assignment"
            pending={operations.pending()}
            onClose={() => setVacancy(undefined)}
          >
            <p>
              Reassign this part to someone else or remove it from the
              completion requirement.
            </p>
            <Feedback operations={operations} />
            <form
              class="space-form"
              onSubmit={operations.submit(
                async (data) => {
                  await resolve({
                    assignmentId: id,
                    replacement:
                      (field(data, "member") as Id<"profiles">) || undefined,
                  });
                  setVacancy(undefined);
                },
                false,
                "Assignment resolved",
              )}
            >
              <label>
                Choose an action
                <select name="member">
                  <option value="">Remove requirement</option>
                  <For
                    each={props.team.members.filter(
                      (entry) =>
                        !activeRows().some(
                          (row) => row.profileId === entry.profileId,
                        ),
                    )}
                  >
                    {(entry) => (
                      <option value={entry.profileId}>
                        Assign to @{entry.name}
                      </option>
                    )}
                  </For>
                </select>
              </label>
              <footer>
                <button
                  type="button"
                  onClick={() => setVacancy(undefined)}
                  disabled={operations.pending()}
                >
                  Cancel
                </button>
                <button class="primary-action" disabled={operations.pending()}>
                  Confirm
                </button>
              </footer>
            </form>
          </WorkspaceDialog>
        )}
      </RetainedShow>
    </section>
  );
}

export function TaskAssistant(props: { item: ItemView }) {
  const available = createQuery(api.assistant.available, () => ({
    workspaceId: props.item.workspaceId,
  }));
  const suggest = createConvexAction(api.assistant.suggest);
  const operations = useOperation();
  const [answer, setAnswer] = createSignal("");
  return (
    <Show when={available()}>
      <details class="space-item-section">
        <summary>Suggest next steps with AI</summary>
        <p class="collab-muted">
          This sends the task title and any context you enter to the configured
          AI provider.
        </p>
        <form
          class="space-form"
          onSubmit={operations.submit(
            async (data) => {
              setAnswer(
                await suggest({
                  itemId: props.item._id,
                  confirmTitle: props.item.title,
                  description: field(data, "context") || undefined,
                }),
              );
            },
            false,
            "",
          )}
        >
          <label>
            Optional context
            <textarea name="context" maxlength={1200} />
          </label>
          <label class="space-check">
            <input type="checkbox" required /> Allow sending the task title and
            context
          </label>
          <button type="submit" disabled={operations.pending()}>
            Get draft steps
          </button>
        </form>
        <Feedback operations={operations} />
        <Show when={answer()}>
          <p class="collab-ai-answer">{answer()}</p>
        </Show>
      </details>
    </Show>
  );
}
