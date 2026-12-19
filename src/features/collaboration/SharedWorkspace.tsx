import { RetainedShow } from "../../components/ui";
import { createMemo, createSignal, For, Show } from "solid-js";
import { useLocation, useNavigate } from "@solidjs/router";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { createMutation, createQuery } from "../../convex";
import { Icon, type IconName } from "../../Icon";
import { useItems, type ItemView } from "../items/context";
import { useItemPanelRoute } from "../items/routing";
import { dateFromKey, workspaceDateKey } from "../items/dates";
import { WorkspaceCalendar } from "./WorkspaceCalendar";
import { GoalSummary, Productivity } from "./Productivity";
import { Sharing } from "./Sharing";
import { FocusSessions, WorkspaceNotes } from "./TeamTools";
import { WorkspacePeople } from "./WorkspacePeople";
import { AssigneePicker } from "./TaskDetails";
import {
  Feedback,
  field,
  MemberAvatar,
  useClock,
  useOperation,
  WorkspaceDialog,
  WorkspaceEmpty,
  type Team,
} from "./ui";

const route = "/app/collaboration";
const sections = [
  { id: "tasks", label: "Tasks", icon: "checkSquare" },
  { id: "calendar", label: "Calendar", icon: "calendar" },
  { id: "notes", label: "Notes", icon: "description" },
  { id: "people", label: "People", icon: "users" },
  { id: "activity", label: "Activity", icon: "clock" },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  icon: IconName;
}>;
const more = [
  { id: "goals", label: "Goals and routines", icon: "flag" },
  { id: "sharing", label: "Personal sharing", icon: "share" },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  icon: IconName;
}>;

export function SharedWorkspace(props: {
  workspaceId: Id<"workspaces">;
  invitationCount: number;
  onCreateWorkspace: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const team = createQuery(api.collaboration.overview, () => ({
    workspaceId: props.workspaceId,
  }));
  const assignments = createQuery(api.collaboration.assignments, () => ({
    workspaceId: props.workspaceId,
  }));
  const section = () =>
    [...sections, ...more].find((entry) => entry.id === location.query.section)
      ?.id ?? "tasks";
  return (
    <Show
      when={team()}
      fallback={<p role="status">This workspace is unavailable.</p>}
    >
      {(view) => (
        <>
          <header class="space-workspace-header">
            <a class="space-back" href={`${route}?section=workspaces`}>
              <Icon name="grid" size={14} /> All workspaces
              <Show when={props.invitationCount > 0}>
                <span class="space-count">
                  {props.invitationCount}{" "}
                  {props.invitationCount === 1 ? "invitation" : "invitations"}
                </span>
              </Show>
            </a>
            <div class="space-workspace-name">
              <span class="space-workspace-icon" aria-hidden="true">
                {view().name.slice(0, 2).toUpperCase()}
              </span>
              <div>
                <h2>{view().name}</h2>
                <a class="space-member-link" href={`${route}?section=people`}>
                  {view().members.length}{" "}
                  {view().members.length === 1 ? "person" : "people"}
                </a>
              </div>
              <details class="space-menu space-workspace-menu">
                <summary aria-label="Workspace actions">
                  <Icon name="more" size={21} />
                </summary>
                <div>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                      props.onCreateWorkspace();
                    }}
                  >
                    <Icon name="plus" size={16} /> New shared workspace
                  </button>
                </div>
              </details>
            </div>
            <nav class="space-nav" aria-label="Workspace navigation">
              <For each={sections}>
                {(entry) => (
                  <a
                    href={`${route}?section=${entry.id}`}
                    aria-current={section() === entry.id ? "page" : undefined}
                  >
                    <Icon name={entry.icon} size={17} />
                    {entry.label}
                  </a>
                )}
              </For>
              <details class="space-menu space-nav-more">
                <summary
                  class={{
                    current: more.some((entry) => entry.id === section()),
                  }}
                >
                  <Icon name="more" size={17} /> More
                </summary>
                <div>
                  <For each={more}>
                    {(entry) => (
                      <a
                        href={`${route}?section=${entry.id}`}
                        aria-current={
                          section() === entry.id ? "page" : undefined
                        }
                        onClick={(event) =>
                          event.currentTarget
                            .closest("details")
                            ?.removeAttribute("open")
                        }
                      >
                        <Icon name={entry.icon} size={16} />
                        {entry.label}
                      </a>
                    )}
                  </For>
                </div>
              </details>
            </nav>
          </header>
          <Show when={section() === "tasks"}>
            <WorkspaceTasks
              workspaceId={props.workspaceId}
              team={view()}
              assignments={assignments() ?? []}
            />
          </Show>
          <Show when={section() === "calendar"}>
            <div class="space-area-stack">
              <WorkspaceCalendar
                workspaceId={props.workspaceId}
                team={view()}
                assignments={assignments() ?? []}
              />
              <FocusSessions workspaceId={props.workspaceId} team={view()} />
            </div>
          </Show>
          <Show when={section() === "notes"}>
            <WorkspaceNotes workspaceId={props.workspaceId} />
          </Show>
          <Show when={section() === "people"}>
            <WorkspacePeople
              workspaceId={props.workspaceId}
              team={view()}
              onLeave={() => navigate(`${route}?section=workspaces`)}
            />
          </Show>
          <Show when={section() === "activity"}>
            <WorkspaceActivity team={view()} workspaceId={props.workspaceId} />
          </Show>
          <Show when={section() === "goals"}>
            <Productivity
              workspaceId={props.workspaceId}
              canManage={view().role !== "member"}
              timezone={view().timezone}
            />
          </Show>
          <Show when={section() === "sharing"}>
            <Sharing workspaceId={props.workspaceId} />
          </Show>
        </>
      )}
    </Show>
  );
}

type TaskScope = "open" | "mine" | "complete";

function WorkspaceTasks(props: {
  workspaceId: Id<"workspaces">;
  team: Team;
  assignments: Doc<"taskAssignments">[];
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const operations = useOperation();
  const markDone = createMutation(api.items.setTaskDone);
  const [scope, setScope] = createSignal<TaskScope>("open");
  const [board, setBoard] = createSignal(false);
  const [dragged, setDragged] = createSignal<Id<"items"> | null>(null);
  const [creating, setCreating] = createSignal(false);
  const now = useClock();
  const today = () => workspaceDateKey(now(), props.team.timezone);
  const tasks = createMemo(() =>
    items.activeItems.filter(
      (item) => item.workspaceId === props.workspaceId && item.type === "Task",
    ),
  );
  const byTask = createMemo(() => {
    const index = new Map<Id<"items">, Doc<"taskAssignments">[]>();
    for (const row of props.assignments) {
      if (row.state === "waived") continue;
      const entries = index.get(row.itemId) ?? [];
      entries.push(row);
      index.set(row.itemId, entries);
    }
    return index;
  });
  const mine = (item: ItemView) =>
    byTask()
      .get(item._id)
      ?.some(
        (row) => row.profileId === props.team.me && row.state === "pending",
      );
  const visible = (value: TaskScope) =>
    tasks().filter((item) =>
      value === "complete"
        ? item.status === "Done"
        : item.status !== "Done" && (value === "open" || mine(item)),
    );
  const rows = createMemo(() =>
    [...visible(scope())].sort(
      (a, b) =>
        (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
        b.createdAt - a.createdAt,
    ),
  );
  const filters: { id: TaskScope; name: string }[] = [
    { id: "open", name: "Open" },
    { id: "mine", name: "Assigned to me" },
    { id: "complete", name: "Completed" },
  ];
  const taskInfo = (item: ItemView) => {
    const assignments = byTask().get(item._id) ?? [];
    return {
      members: props.team.members.filter((member) =>
        assignments.some(
          (row) => row.profileId === member.profileId && row.state !== "vacant",
        ),
      ),
      vacant: assignments.some((row) => row.state === "vacant"),
      done: assignments.filter((row) => row.state === "done").length,
      count: assignments.length,
    };
  };
  // Shared status follows assignments. Only offer moves caused by my own part.
  const destination = (item: ItemView) => {
    if (operations.pending() || item.status === "Done") return;
    const info = taskInfo(item);
    if (mine(item))
      return info.done + 1 === info.count ? "Done" : "In Progress";
    if (
      info.done === 1 &&
      byTask()
        .get(item._id)
        ?.some((row) => row.profileId === props.team.me && row.state === "done")
    )
      return "Todo";
  };
  const dropTarget = () => {
    const item = tasks().find((task) => task._id === dragged());
    return item && destination(item);
  };
  const move = (item: ItemView, target: string) => {
    if (destination(item) !== target) return;
    const done = target !== "Todo";
    void operations.run(
      () => markDone({ itemId: item._id, done }),
      done ? "Your part is complete" : "Your part is reopened",
    );
  };
  return (
    <section class="space-surface space-tasks">
      <header class="space-section-head">
        <div>
          <h3>Tasks</h3>
          <Show when={board()}>
            <p>Columns reflect how many people have finished their part.</p>
          </Show>
        </div>
        <div class="collab-actions">
          <div class="task-view-switch" role="group" aria-label="Task view">
            <button
              type="button"
              aria-label="List view"
              aria-pressed={board() ? "false" : "true"}
              onClick={() => setBoard(false)}
            >
              <Icon name="list" size={16} /> List
            </button>
            <button
              type="button"
              aria-label="Board view"
              aria-pressed={board() ? "true" : "false"}
              onClick={() => setBoard(true)}
            >
              <Icon name="grid" size={16} /> Board
            </button>
          </div>
          <button
            class="primary-action"
            type="button"
            onClick={() => setCreating(true)}
          >
            <Icon name="plus" size={17} /> New task
          </button>
        </div>
      </header>
      <Feedback operations={operations} />
      <Show when={tasks().length > 0 && !board()}>
        <div class="space-segments" aria-label="Filter tasks">
          <For each={filters}>
            {(filter) => (
              <button
                type="button"
                aria-pressed={scope() === filter.id ? "true" : "false"}
                onClick={() => {
                  setScope(filter.id);
                  setBoard(false);
                }}
              >
                {filter.name} <small>{visible(filter.id).length}</small>
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show
        when={board()}
        fallback={
          <Show
            when={rows().length > 0}
            fallback={
              <WorkspaceEmpty
                icon="checkSquare"
                title={
                  tasks().length === 0
                    ? "Start with a task"
                    : scope() === "mine"
                      ? "Nothing assigned to you"
                      : scope() === "complete"
                        ? "No completed tasks yet"
                        : "You’re all caught up"
                }
                text={
                  tasks().length === 0
                    ? "Add something the workspace can work on together."
                    : undefined
                }
              >
                <Show when={tasks().length === 0}>
                  <a href={`${route}?section=sharing`}>
                    Share an existing task
                  </a>
                  <Show
                    when={
                      props.team.role !== "member" &&
                      props.team.members.length === 1
                    }
                  >
                    <a href={`${route}?section=people`}>
                      Invite someone to work with
                    </a>
                  </Show>
                </Show>
              </WorkspaceEmpty>
            }
          >
            <div class="space-task-table">
              <div class="space-task-columns" aria-hidden="true">
                <span>Task</span>
                <span>Assigned to</span>
                <span>Due</span>
                <span>Status</span>
              </div>
              <For each={rows()} keyed={(item) => item._id}>
                {(item) => {
                  const info = () => taskInfo(item());
                  return (
                    <div data-motion-key={item()._id} class="space-task-row">
                      <button
                        type="button"
                        class="space-task-title"
                        onClick={() => panel.openItem(item()._id)}
                      >
                        <Icon name="checkSquare" size={17} />
                        <span>{item().title}</span>
                      </button>
                      <span class="space-task-members">
                        <Show
                          when={info().members.length}
                          fallback={
                            <small>
                              {info().vacant
                                ? "Needs reassignment"
                                : "Unassigned"}
                            </small>
                          }
                        >
                          <span
                            class="space-avatar-stack"
                            aria-label={info()
                              .members.map((person) => person.name)
                              .join(", ")}
                            title={info()
                              .members.map((person) => "@" + person.name)
                              .join(", ")}
                          >
                            <For each={info().members.slice(0, 3)}>
                              {(person) => (
                                <MemberAvatar
                                  name={person.name}
                                  color={person.color}
                                  size="small"
                                />
                              )}
                            </For>
                          </span>
                          <small>
                            {info().members.length === 1
                              ? "@" + info().members[0].name
                              : `${info().members.length} people`}
                          </small>
                          <Show when={info().vacant}>
                            <small title="Needs reassignment">
                              · Needs review
                            </small>
                          </Show>
                        </Show>
                      </span>
                      <span
                        class={{
                          "space-overdue":
                            !!item().dueDate &&
                            item().dueDate! < today() &&
                            item().status !== "Done",
                        }}
                      >
                        {item().dueDate ? (
                          <time datetime={item().dueDate}>
                            {item().dueDate === today()
                              ? "Today"
                              : dateFromKey(item().dueDate!).toLocaleDateString(
                                  undefined,
                                  { month: "short", day: "numeric" },
                                )}
                          </time>
                        ) : (
                          <span class="collab-muted">–</span>
                        )}
                      </span>
                      <span class="space-task-state">
                        <Show
                          when={mine(item())}
                          fallback={
                            <span
                              class="space-role"
                              data-status={item().status ?? "Todo"}
                            >
                              {item().status === "Done"
                                ? "Done"
                                : info().count > 1
                                  ? `${info().done}/${info().count} done`
                                  : item().status === "In Progress"
                                    ? "In progress"
                                    : "To do"}
                            </span>
                          }
                        >
                          <button
                            type="button"
                            disabled={operations.pending()}
                            onClick={() =>
                              void operations.run(
                                () =>
                                  markDone({ itemId: item()._id, done: true }),
                                "Your part is complete",
                              )
                            }
                          >
                            {info().count > 1
                              ? "Complete my part"
                              : "Mark done"}
                          </button>
                        </Show>
                      </span>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>
        }
      >
        <div class="collab-kanban space-board">
          <For
            each={[
              { status: "Todo", title: "To do" },
              { status: "In Progress", title: "In progress" },
              { status: "Done", title: "Done" },
            ]}
          >
            {(column) => (
              <section
                data-status={column.status}
                class={{ "can-drop": dropTarget() === column.status }}
                onDragOver={(event) => {
                  if (dropTarget() === column.status) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const item = tasks().find((task) => task._id === dragged());
                  setDragged(null);
                  if (item) move(item, column.status);
                }}
              >
                <h4>
                  {column.title}{" "}
                  <span class="space-count">
                    {
                      tasks().filter(
                        (item) => (item.status ?? "Todo") === column.status,
                      ).length
                    }
                  </span>
                </h4>
                <For
                  each={tasks().filter(
                    (item) => (item.status ?? "Todo") === column.status,
                  )}
                  keyed={(item) => item._id}
                  fallback={<p>No tasks</p>}
                >
                  {(item) => (
                    <article
                      data-motion-key={item()._id}
                      class="space-board-task"
                      aria-current={
                        panel.search().item === item()._id ? "true" : undefined
                      }
                      draggable={
                        destination(item()) &&
                        destination(item()) !== column.status
                          ? "true"
                          : "false"
                      }
                      onDragStart={(event) => {
                        event.dataTransfer?.setData("text/plain", item()._id);
                        setDragged(item()._id);
                      }}
                      onDragEnd={() => setDragged(null)}
                      data-lifted={dragged() === item()._id}
                    >
                      <button
                        type="button"
                        onClick={() => panel.openItem(item()._id)}
                      >
                        {item().title}
                        <Show when={item().dueDate}>
                          {(date) => <time datetime={date()}>{date()}</time>}
                        </Show>
                        <For each={item().tags.slice(0, 2)}>
                          {(tag) => <small>#{tag}</small>}
                        </For>
                      </button>
                      <Show when={destination(item())}>
                        {(target) => (
                          <select
                            aria-label={`Move ${item().title}`}
                            onChange={(event) => {
                              const value = event.currentTarget.value;
                              event.currentTarget.selectedIndex = 0;
                              if (value) move(item(), value);
                            }}
                          >
                            <option value="">
                              {target() === column.status ? "My part" : "Move"}
                            </option>
                            <option value={target()}>
                              {target() === "Todo"
                                ? "Reopen my part"
                                : "Complete my part"}{" "}
                              · {target()}
                            </option>
                          </select>
                        )}
                      </Show>
                    </article>
                  )}
                </For>
              </section>
            )}
          </For>
        </div>
      </Show>
      <RetainedShow when={creating()}>
        <NewTask
          workspaceId={props.workspaceId}
          team={props.team}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setScope("open");
            panel.openItem(id);
          }}
        />
      </RetainedShow>
    </section>
  );
}

function NewTask(props: {
  workspaceId: Id<"workspaces">;
  team: Team;
  onClose: () => void;
  onCreated: (id: Id<"items">) => void;
}) {
  const operations = useOperation();
  const create = createMutation(api.items.create);
  const [assignees, setAssignees] = createSignal<Id<"profiles">[]>([]);
  return (
    <WorkspaceDialog
      title="New task"
      onClose={props.onClose}
      pending={operations.pending()}
    >
      <Feedback operations={operations} />
      <form
        class="space-form"
        onSubmit={operations.submit(
          async (data) => {
            const id = await create({
              workspaceId: props.workspaceId,
              title: field(data, "title"),
              type: "Task",
              dueDate: field(data, "date") || null,
              description: field(data, "description") || null,
              assignees: assignees(),
              areaId: null,
              status: "Todo",
              priority: null,
              amount: null,
              financialState: null,
              parentId: null,
              tags: [],
            });
            props.onCreated(id);
          },
          false,
          "",
        )}
      >
        <label>
          Task name
          <input
            name="title"
            placeholder="What needs to be done?"
            required
            autofocus
            maxlength={240}
          />
        </label>
        <label>
          Due date <small>Optional</small>
          <input name="date" type="date" />
        </label>
        <Show when={props.team.role !== "member"}>
          <AssigneePicker
            members={props.team.members}
            selected={assignees()}
            onChange={setAssignees}
          />
          <Show when={assignees().length > 1}>
            <p class="collab-muted">
              Everyone you assign completes their own part.
            </p>
          </Show>
        </Show>
        <details class="space-comment-extra">
          <summary>Add a description</summary>
          <label>
            Description
            <textarea name="description" maxlength={5000} rows={3} />
          </label>
        </details>
        <footer>
          <button
            type="button"
            disabled={operations.pending()}
            onClick={props.onClose}
          >
            Cancel
          </button>
          <button class="primary-action" disabled={operations.pending()}>
            Create task
          </button>
        </footer>
      </form>
    </WorkspaceDialog>
  );
}

function WorkspaceActivity(props: {
  workspaceId: Id<"workspaces">;
  team: Team;
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  return (
    <div class="space-activity-layout">
      <section class="space-surface">
        <header class="space-section-head">
          <h3>Recent activity</h3>
        </header>
        <For
          each={props.team.activity}
          keyed={(entry) => entry._id}
          fallback={
            <WorkspaceEmpty
              icon="clock"
              title="No activity yet"
              text="Task updates and membership changes will appear here."
            />
          }
        >
          {(entry) => (
            <div data-motion-key={entry()._id} class="space-directory-row">
              <MemberAvatar name={entry().actor} />
              <span>
                <strong>{entry().actor}</strong>
                <small>{entry().kind}</small>
              </span>
              <Show
                when={
                  items.itemById(entry().itemId)?.workspaceId ===
                    props.workspaceId && entry().itemId
                }
                keyed
              >
                {(id) => (
                  <button type="button" onClick={() => panel.openItem(id)}>
                    View item
                  </button>
                )}
              </Show>
              <time>{new Date(entry().at).toLocaleDateString()}</time>
            </div>
          )}
        </For>
      </section>
      <aside class="space-area-stack" aria-label="Workspace progress">
        <GoalSummary
          workspaceId={props.workspaceId}
          timezone={props.team.timezone}
        />
        <Sharing workspaceId={props.workspaceId} summaryOnly />
      </aside>
    </div>
  );
}
