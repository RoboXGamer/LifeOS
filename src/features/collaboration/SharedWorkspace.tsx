import { createEffect, createSignal, For, Show, untrack } from "solid-js";
import { useLocation } from "@solidjs/router";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { createConvexAction, createMutation, createQuery } from "../../convex";
import { useItems } from "../items/context";
import { useItemPanelRoute } from "../items/routing";
import { workspaceDateKey } from "../items/dates";
import { Card, Feedback, field, useClock, useOperation, type Team } from "./ui";
import { WorkspaceCalendar } from "./WorkspaceCalendar";
import { GoalSummary, Productivity } from "./Productivity";
import { Sharing } from "./Sharing";
import { TeamTools } from "./TeamTools";
import { Icon } from "../../Icon";

const tabs = [
  "Overview",
  "Tasks",
  "Calendar",
  "Sharing",
  "Goals & routines",
  "Team",
] as const;

export function SharedWorkspace(props: { workspaceId: Id<"workspaces"> }) {
  const location = useLocation();
  const team = createQuery(api.collaboration.overview, () => ({
    workspaceId: props.workspaceId,
  }));
  const assignments = createQuery(
    api.collaboration.assignments,
    () => ({ workspaceId: props.workspaceId }),
    { initialValue: [] },
  );
  const [tab, setTab] = createSignal<(typeof tabs)[number]>(
    untrack(() =>
      location.query.task
        ? "Tasks"
        : location.query.discussion
          ? "Team"
          : "Overview",
    ),
  );
  const items = useItems();
  const panel = useItemPanelRoute();
  const now = useClock();
  createEffect(
    () =>
      typeof location.query.task === "string"
        ? `task:${location.query.task}`
        : typeof location.query.discussion === "string"
          ? `discussion:${location.query.discussion}`
          : "",
    (shortcut) => {
      if (shortcut.startsWith("task:")) setTab("Tasks");
      else if (shortcut.startsWith("discussion:")) setTab("Team");
    },
  );
  const tasks = () =>
    items.activeItems.filter(
      (item) => item.workspaceId === props.workspaceId && item.type === "Task",
    );

  return (
    <Show
      when={team()}
      fallback={<p role="status">Shared Workspace unavailable.</p>}
    >
      {(view) => (
        <>
          <nav aria-label="Collaboration sections" class="collab-tabs">
            <For each={tabs}>
              {(entry) => (
                <button
                  type="button"
                  aria-pressed={tab() === entry ? "true" : "false"}
                  onClick={() => setTab(entry)}
                >
                  {entry}
                </button>
              )}
            </For>
          </nav>
          <Show when={tab() === "Overview"}>
            <div class="collab-overview-head">
              <div>
                <span class="collab-eyebrow">SHARED WORKSPACE</span>
                <h3>Your team at a glance</h3>
                <p>Keep track of what’s moving and what needs attention.</p>
              </div>
              <button type="button" onClick={() => setTab("Tasks")}>
                Open task board <Icon name="chevronRight" size={15} />
              </button>
            </div>
            <div class="collab-metrics">
              <div>
                <span class="collab-metric-icon">
                  <Icon name="checkSquare" size={18} />
                </span>
                <span>
                  <small>OPEN TASKS</small>
                  <strong>
                    {tasks().filter((item) => item.status !== "Done").length}
                  </strong>
                </span>
              </div>
              <div>
                <span class="collab-metric-icon collab-metric-green">
                  <Icon name="chart" size={18} />
                </span>
                <span>
                  <small>COMPLETED</small>
                  <strong>
                    {tasks().filter((item) => item.status === "Done").length}
                  </strong>
                </span>
              </div>
              <div>
                <span class="collab-metric-icon collab-metric-blue">
                  <Icon name="users" size={18} />
                </span>
                <span>
                  <small>MEMBERS</small>
                  <strong>{view().members.length}</strong>
                </span>
              </div>
            </div>
            <div class="collab-grid">
              <Card title="Upcoming deadlines">
                <For
                  each={items.activeItems
                    .filter(
                      (item) =>
                        item.workspaceId === props.workspaceId &&
                        item.dueDate &&
                        item.dueDate >=
                          workspaceDateKey(now(), view().timezone) &&
                        item.status !== "Done",
                    )
                    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
                    .slice(0, 6)}
                  fallback={<p>No dated work.</p>}
                >
                  {(item) => (
                    <div class="collab-row">
                      <button
                        type="button"
                        onClick={() => panel.openItem(item._id)}
                      >
                        {item.title}
                      </button>
                      <time>{item.dueDate}</time>
                    </div>
                  )}
                </For>
                <button type="button" onClick={() => setTab("Calendar")}>
                  Open shared calendar
                </button>
              </Card>
              <Sharing workspaceId={props.workspaceId} summaryOnly />
              <GoalSummary
                workspaceId={props.workspaceId}
                timezone={view().timezone}
              />
              <Card title="Activity">
                <For
                  each={view().activity}
                  keyed={(entry) => entry._id}
                  fallback={<p>No activity yet.</p>}
                >
                  {(entry) => (
                    <div class="collab-row">
                      <span>
                        {entry().actor} · {entry().kind}
                      </span>
                      <small>{new Date(entry().at).toLocaleString()}</small>
                    </div>
                  )}
                </For>
              </Card>
            </div>
          </Show>
          <Show when={tab() === "Tasks"}>
            <SharedTasks workspaceId={props.workspaceId} team={view()} />
          </Show>
          <Show when={tab() === "Calendar"}>
            <WorkspaceCalendar
              workspaceId={props.workspaceId}
              team={view()}
              assignments={assignments() ?? []}
            />
          </Show>
          <Show when={tab() === "Sharing"}>
            <Sharing workspaceId={props.workspaceId} />
          </Show>
          <Show when={tab() === "Goals & routines"}>
            <Productivity
              workspaceId={props.workspaceId}
              canManage={view().role !== "member"}
              timezone={view().timezone}
            />
          </Show>
          <Show when={tab() === "Team"}>
            <div class="collab-grid">
              <Membership workspaceId={props.workspaceId} team={view()} />
              <TeamTools workspaceId={props.workspaceId} team={view()} />
            </div>
          </Show>
        </>
      )}
    </Show>
  );
}

function SharedTasks(props: { workspaceId: Id<"workspaces">; team: Team }) {
  const location = useLocation();
  const items = useItems();
  const panel = useItemPanelRoute();
  const operations = useOperation();
  const [selected, setSelected] = createSignal<Id<"items"> | undefined>(
    untrack(() =>
      typeof location.query.task === "string"
        ? (location.query.task as Id<"items">)
        : undefined,
    ),
  );
  const [board, setBoard] = createSignal(false);
  createEffect(
    () => location.query.task,
    (id) => {
      if (typeof id === "string") setSelected(id as Id<"items">);
    },
  );
  const assignments = createQuery(
    api.collaboration.assignments,
    () => ({ workspaceId: props.workspaceId }),
    { initialValue: [] },
  );
  const assign = createMutation(api.collaboration.assign);
  const complete = createMutation(api.items.setTaskDone);
  const reopen = createMutation(api.collaboration.reopen);
  const waive = createMutation(api.collaboration.resolveVacancy);
  const tasks = () =>
    items.activeItems.filter(
      (item) => item.workspaceId === props.workspaceId && item.type === "Task",
    );
  const selectedTask = () => tasks().find((item) => item._id === selected());
  const rows = () =>
    (assignments() ?? []).filter(
      (row) => row.itemId === selected() && row.state !== "waived",
    );
  const [assignmentDraft, setAssignmentDraft] = createSignal<{
    itemId: Id<"items"> | undefined;
    mode: "all" | "single";
    profiles: Id<"profiles">[];
  }>();
  const assignment = () => {
    const draft = assignmentDraft();
    return draft && draft.itemId === selected()
      ? draft
      : {
          itemId: selected(),
          mode: selectedTask()?.sharedCompletion ?? "all",
          profiles: rows()
            .filter((row) => row.state !== "vacant")
            .map((row) => row.profileId),
        };
  };
  const memberName = (id: Id<"profiles">) =>
    props.team.members.find((member) => member.profileId === id)?.name ??
    "Former member";
  const canManage = () => props.team.role !== "member";

  return (
    <Card title="Shared Tasks">
      <div class="collab-actions">
        <button
          type="button"
          class="primary-action"
          onClick={() => panel.createItem()}
        >
          New Item
        </button>
        <button
          type="button"
          aria-pressed={!board() ? "true" : "false"}
          onClick={() => setBoard(false)}
        >
          List
        </button>
        <button
          type="button"
          aria-pressed={board() ? "true" : "false"}
          onClick={() => setBoard(true)}
        >
          Board
        </button>
      </div>
      <Feedback operations={operations} />
      <Show
        when={board()}
        fallback={
          <For
            each={tasks()}
            keyed={(item) => item._id}
            fallback={<p>No Tasks yet.</p>}
          >
            {(item) => (
              <div class="collab-row">
                <button
                  type="button"
                  aria-pressed={selected() === item()._id ? "true" : "false"}
                  onClick={() => setSelected(item()._id)}
                >
                  {item().title}
                </button>
                <small>{item().status ?? "Todo"}</small>
              </div>
            )}
          </For>
        }
      >
        <div class="collab-kanban">
          <For each={["Todo", "In Progress", "Done"] as const}>
            {(state) => (
              <section>
                <h4>{state}</h4>
                <For
                  each={tasks().filter(
                    (item) => (item.status ?? "Todo") === state,
                  )}
                  keyed={(item) => item._id}
                >
                  {(item) => (
                    <button
                      type="button"
                      onClick={() => setSelected(item()._id)}
                    >
                      {item().title}
                    </button>
                  )}
                </For>
              </section>
            )}
          </For>
        </div>
      </Show>
      <Show
        when={selectedTask()}
        fallback={
          <p class="collab-muted">Choose a Task to see its assignments.</p>
        }
      >
        {(task) => (
          <section aria-label="Task assignments">
            <h4>{task().title}</h4>
            <button type="button" onClick={() => panel.openItem(task()._id)}>
              Open Item details
            </button>
            <Show when={task()._id} keyed>
              {(itemId) => (
                <TaskAssistant
                  workspaceId={props.workspaceId}
                  itemId={itemId}
                  title={task().title}
                />
              )}
            </Show>
            <For
              each={rows()}
              keyed={(row) => row._id}
              fallback={<p>Unassigned</p>}
            >
              {(row) => (
                <div class="collab-row">
                  <span>
                    {memberName(row().profileId)} ·{" "}
                    {row().state === "vacant"
                      ? "Needs reassignment"
                      : row().state}
                  </span>
                  <Show
                    when={
                      row().state === "pending" &&
                      row().profileId === props.team.me
                    }
                  >
                    <button
                      type="button"
                      disabled={operations.pending()}
                      onClick={() =>
                        void operations.run(
                          () => complete({ itemId: task()._id, done: true }),
                          "Your part is complete",
                        )
                      }
                    >
                      Complete my part
                    </button>
                  </Show>
                  <Show
                    when={
                      row().state === "done" &&
                      (canManage() || row().profileId === props.team.me) &&
                      props.team.members.some(
                        (member) => member.profileId === row().profileId,
                      )
                    }
                  >
                    <button
                      type="button"
                      disabled={operations.pending()}
                      onClick={() =>
                        void operations.run(() =>
                          reopen({
                            itemId: task()._id,
                            profileId: row().profileId,
                          }),
                        )
                      }
                    >
                      Reopen assignment
                    </button>
                  </Show>
                  <Show when={canManage() && row().state === "vacant"}>
                    <form
                      class="collab-form"
                      onSubmit={operations.submit((data) =>
                        waive({
                          assignmentId: row()._id,
                          replacement:
                            (field(data, "member") as Id<"profiles">) ||
                            undefined,
                        }),
                      )}
                    >
                      <label>
                        Vacant assignment
                        <select name="member">
                          <option value="">Waive</option>
                          <For
                            each={props.team.members.filter(
                              (member) =>
                                !rows().some(
                                  (entry) =>
                                    entry.profileId === member.profileId &&
                                    entry.state !== "vacant",
                                ),
                            )}
                            keyed={(member) => member.profileId}
                          >
                            {(member) => (
                              <option value={member().profileId}>
                                {member().name}
                              </option>
                            )}
                          </For>
                        </select>
                      </label>
                      <button disabled={operations.pending()}>
                        Resolve assignment
                      </button>
                    </form>
                  </Show>
                </div>
              )}
            </For>
            <Show when={canManage() && task().status !== "Done"}>
              <form
                class="collab-form"
                onSubmit={operations.submit(async () => {
                  const draft = assignment();
                  await assign({
                    itemId: task()._id,
                    profiles: draft.profiles,
                    mode: draft.mode,
                  });
                  if (assignmentDraft() === draft)
                    setAssignmentDraft(undefined);
                }, false)}
              >
                <label>
                  Completion rule
                  <select
                    name="mode"
                    value={assignment().mode}
                    onChange={(event) =>
                      setAssignmentDraft({
                        ...assignment(),
                        mode:
                          event.currentTarget.value === "single"
                            ? "single"
                            : "all",
                      })
                    }
                  >
                    <option value="all">Everyone completes</option>
                    <option value="single">Single assignee</option>
                  </select>
                </label>
                <fieldset>
                  <legend>Assignees</legend>
                  <For
                    each={props.team.members}
                    keyed={(member) => member.profileId}
                  >
                    {(member) => (
                      <label>
                        <input
                          type="checkbox"
                          name="assignee"
                          value={member().profileId}
                          checked={assignment().profiles.includes(
                            member().profileId,
                          )}
                          onChange={(event) => {
                            const draft = assignment();
                            const profileId = member().profileId;
                            setAssignmentDraft({
                              ...draft,
                              profiles: event.currentTarget.checked
                                ? [...draft.profiles, profileId]
                                : draft.profiles.filter(
                                    (id) => id !== profileId,
                                  ),
                            });
                          }}
                        />{" "}
                        {member().name}
                      </label>
                    )}
                  </For>
                </fieldset>
                <button type="submit" disabled={operations.pending()}>
                  Save assignments
                </button>
              </form>
            </Show>
          </section>
        )}
      </Show>
    </Card>
  );
}

function TaskAssistant(props: {
  workspaceId: Id<"workspaces">;
  itemId: Id<"items">;
  title: string;
}) {
  const available = createQuery(
    api.assistant.available,
    () => ({ workspaceId: props.workspaceId }),
    { initialValue: false },
  );
  const suggest = createConvexAction(api.assistant.suggest);
  const operations = useOperation();
  const [answer, setAnswer] = createSignal<{
    itemId: Id<"items">;
    text: string;
  }>();
  return (
    <Show when={available()}>
      <details>
        <summary>Suggest next steps with AI</summary>
        <p class="collab-muted">
          This sends the selected Task title and any context you enter to the
          configured AI provider.
        </p>
        <form
          class="collab-form"
          onSubmit={operations.submit(async (data) => {
            const itemId = props.itemId;
            const text = await suggest({
              itemId,
              confirmTitle: props.title,
              description: field(data, "context") || undefined,
            });
            setAnswer({ itemId, text });
          }, false)}
        >
          <label>
            Optional context
            <textarea name="context" maxlength={1200} />
          </label>
          <label>
            <input type="checkbox" required /> Send this context
          </label>
          <button disabled={operations.pending()}>Get draft steps</button>
        </form>
        <Feedback operations={operations} />
        <Show when={answer()?.itemId === props.itemId}>
          <p class="collab-ai-answer">{answer()?.text}</p>
        </Show>
      </details>
    </Show>
  );
}

function Membership(props: { workspaceId: Id<"workspaces">; team: Team }) {
  const operations = useOperation();
  const invite = createMutation(api.collaboration.invite);
  const revoke = createMutation(api.collaboration.revokeInvitation);
  const settings = createMutation(api.collaboration.memberSettings);
  const workspaceSettings = createMutation(api.collaboration.workspaceSettings);
  const remove = createMutation(api.collaboration.removeMember);
  const changeRole = createMutation(api.collaboration.setMemberRole);
  const transfer = createMutation(api.collaboration.transferOwnership);
  const me = () =>
    props.team.members.find((row) => row.profileId === props.team.me);
  const canManage = () => props.team.role !== "member";
  const owner = () => props.team.role === "owner";

  return (
    <Card title="Members">
      <Feedback operations={operations} />
      <For each={props.team.members} keyed={(member) => member.profileId}>
        {(member) => (
          <div class="collab-row">
            <span>
              <i
                class="collab-dot"
                style={{ "background-color": member().color }}
              />
              {member().name}{" "}
              <small>
                {member().role}
                {member().availability ? " · " + member().availability : ""}
              </small>
            </span>
            <Show when={member().role !== "owner"}>
              <div class="collab-actions">
                <Show when={owner() && member().profileId !== props.team.me}>
                  <button
                    type="button"
                    disabled={operations.pending()}
                    onClick={() =>
                      void operations.run(() =>
                        changeRole({
                          workspaceId: props.workspaceId,
                          profileId: member().profileId,
                          role:
                            member().role === "manager" ? "member" : "manager",
                        }),
                      )
                    }
                  >
                    {member().role === "manager"
                      ? "Make member"
                      : "Make manager"}
                  </button>
                  <button
                    type="button"
                    disabled={operations.pending()}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Transfer Workspace ownership to this member?",
                        )
                      )
                        void operations.run(() =>
                          transfer({
                            workspaceId: props.workspaceId,
                            profileId: member().profileId,
                          }),
                        );
                    }}
                  >
                    Transfer ownership
                  </button>
                </Show>
                <Show
                  when={
                    member().profileId === props.team.me ||
                    owner() ||
                    (canManage() && member().role === "member")
                  }
                >
                  <button
                    type="button"
                    disabled={operations.pending()}
                    onClick={() => {
                      if (
                        window.confirm(
                          member().profileId === props.team.me
                            ? "Leave this Workspace?"
                            : "Remove this member?",
                        )
                      )
                        void operations.run(() =>
                          remove({
                            workspaceId: props.workspaceId,
                            profileId: member().profileId,
                          }),
                        );
                    }}
                  >
                    {member().profileId === props.team.me ? "Leave" : "Remove"}
                  </button>
                </Show>
              </div>
            </Show>
          </div>
        )}
      </For>
      <form
        class="collab-form"
        onSubmit={operations.submit((data) => {
          const availability = field(data, "availability");
          return settings({
            workspaceId: props.workspaceId,
            color: field(data, "color"),
            availability:
              availability === "free" ||
              availability === "busy" ||
              availability === "open"
                ? availability
                : undefined,
          });
        }, false)}
      >
        <label>
          Your colour
          <input
            type="color"
            name="color"
            defaultValue={me()?.color ?? "#7654e8"}
          />
        </label>
        <label>
          Availability
          <select name="availability" value={me()?.availability ?? ""}>
            <option value="">Private</option>
            <option value="free">Free</option>
            <option value="busy">Busy</option>
            <option value="open">Open to collaboration</option>
          </select>
        </label>
        <button disabled={operations.pending()}>Save preferences</button>
      </form>
      <Show when={canManage()}>
        <form
          class="collab-form"
          onSubmit={operations.submit((data) =>
            invite({
              workspaceId: props.workspaceId,
              username: field(data, "username"),
              role: field(data, "role") === "manager" ? "manager" : "member",
            }),
          )}
        >
          <label>
            Account username
            <input name="username" required placeholder="@username" />
          </label>
          <Show when={owner()}>
            <label>
              Role
              <select name="role">
                <option value="member">Member</option>
                <option value="manager">Manager</option>
              </select>
            </label>
          </Show>
          <button disabled={operations.pending()}>Invite</button>
        </form>
        <For each={props.team.pending} keyed={(invite) => invite._id}>
          {(entry) => (
            <div class="collab-row">
              <span>
                Invited {entry().name} · {entry().role}
              </span>
              <Show when={owner() || entry().role === "member"}>
                <button
                  type="button"
                  disabled={operations.pending()}
                  onClick={() =>
                    void operations.run(() =>
                      revoke({
                        workspaceId: props.workspaceId,
                        inviteId: entry()._id,
                      }),
                    )
                  }
                >
                  Revoke
                </button>
              </Show>
            </div>
          )}
        </For>
        <form
          class="collab-form"
          onSubmit={operations.submit(
            (data) =>
              workspaceSettings({
                workspaceId: props.workspaceId,
                timezone: field(data, "timezone"),
              }),
            false,
          )}
        >
          <label>
            Workspace time zone
            <input
              name="timezone"
              defaultValue={props.team.timezone}
              required
            />
          </label>
          <button disabled={operations.pending()}>Save time zone</button>
        </form>
      </Show>
    </Card>
  );
}
