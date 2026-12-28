import { Notice } from "../../components/ui/Notice";
import { RetainedShow } from "../../components/ui";
import { createSignal, For, Show } from "solid-js";
import { api } from "../../../convex/_generated/api";
import type { Id, Doc } from "../../../convex/_generated/dataModel";
import { createMutation, createQuery } from "../../convex";
import { useItems } from "../items/context";
import { localDateKey, workspaceDateKey } from "../items/dates";
import { useItemPanelRoute } from "../items/routing";
import {
  Card,
  Feedback,
  field,
  useClock,
  useOperation,
  WorkspaceDialog,
} from "./ui";
import { ItemFiles } from "./TeamTools";
import { Icon, type IconName } from "../../Icon";

type WorkspaceScope = {
  workspaceId: Id<"workspaces">;
  canManage: boolean;
  timezone?: string;
};

function week(now: number, timezone?: string) {
  const day = timezone
    ? workspaceDateKey(now, timezone)
    : localDateKey(new Date(now));
  const first = new Date(day + "T12:00:00.000Z");
  first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
  const last = new Date(first);
  last.setUTCDate(last.getUTCDate() + 6);
  return {
    weekFrom: first.toISOString().slice(0, 10),
    weekTo: last.toISOString().slice(0, 10),
  };
}

const toolTabs: { name: string; icon: IconName }[] = [
  {
    name: "Goals & habits",
    icon: "flag",
  },
  {
    name: "Recurring",
    icon: "calendar",
  },
  {
    name: "Automations",
    icon: "sparkle",
  },
  {
    name: "Reminders",
    icon: "clock",
  },
  {
    name: "Files & notes",
    icon: "folder",
  },
];

export function Productivity(
  props: WorkspaceScope & { includeFiles?: boolean },
) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const [tab, setTab] = createSignal("Goals & habits");
  const availableTabs = () =>
    toolTabs.filter(
      (entry) => props.includeFiles || entry.name !== "Files & notes",
    );
  return (
    <section class="collab-toolbox">
      <div class="collab-tool-layout">
        <nav class="collab-tool-nav" aria-label="Workspace tools">
          <For each={availableTabs()}>
            {(entry) => (
              <button
                type="button"
                aria-pressed={tab() === entry.name ? "true" : "false"}
                onClick={() => setTab(entry.name)}
              >
                <Icon name={entry.icon} size={17} />
                <span>{entry.name}</span>
                <Icon name="chevronRight" size={15} class="collab-tool-arrow" />
              </button>
            )}
          </For>
        </nav>
        <div class="collab-tool-content">
          <Show when={tab() === "Goals & habits"}>
            <Goals
              workspaceId={props.workspaceId}
              canManage={props.canManage}
              timezone={props.timezone}
            />
          </Show>
          <Show when={tab() === "Recurring"}>
            <Recurring
              workspaceId={props.workspaceId}
              canManage={props.canManage}
              timezone={props.timezone}
            />
          </Show>
          <Show when={tab() === "Automations"}>
            <Automation
              workspaceId={props.workspaceId}
              canManage={props.canManage}
            />
          </Show>
          <Show when={tab() === "Reminders"}>
            <Card title="In-app reminders">
              <For
                each={items.activeItems.filter(
                  (item) =>
                    item.workspaceId === props.workspaceId &&
                    item.automationGenerated &&
                    item.type === "Note",
                )}
                keyed={(item) => item._id}
                fallback={<p>No reminders.</p>}
              >
                {(item) => (
                  <div data-motion-key={item()._id} class="collab-row">
                    <button
                      type="button"
                      onClick={() => panel.openItem(item()._id)}
                    >
                      {item().title}
                    </button>
                    <small>{item().dueDate}</small>
                  </div>
                )}
              </For>
            </Card>
          </Show>
          <Show when={tab() === "Files & notes" && props.includeFiles}>
            <ItemFiles workspaceId={props.workspaceId} />
          </Show>
        </div>
      </div>
    </section>
  );
}

export function GoalSummary(props: {
  workspaceId: Id<"workspaces">;
  timezone?: string;
}) {
  const now = useClock();
  const data = createQuery(api.progress.view, () => ({
    workspaceId: props.workspaceId,
    ...week(now(), props.timezone),
  }));
  return (
    <Card title="Goals and milestones">
      <For
        each={(data()?.goals ?? []).filter((goal) => !goal.closed).slice(0, 6)}
        keyed={(goal) => goal._id}
        fallback={<p>No active goals.</p>}
      >
        {(goal) => (
          <div data-motion-key={goal()._id} class="collab-row">
            <strong>{goal().title}</strong>
            <span>
              {goal().current}/{goal().target} {goal().unit}
            </span>
          </div>
        )}
      </For>
    </Card>
  );
}

function Goals(props: WorkspaceScope) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const operations = useOperation();
  const now = useClock();
  const data = createQuery(api.progress.view, () => ({
    workspaceId: props.workspaceId,
    ...week(now(), props.timezone),
  }));
  const addGoal = createMutation(api.progress.goal);
  const addHabit = createMutation(api.progress.habit);
  const markHabit = createMutation(api.progress.markHabitDay);
  const log = createMutation(api.progress.log);
  const correct = createMutation(api.progress.correct);
  const linkTask = createMutation(api.progress.linkTask);
  const [history, setHistory] = createSignal<Id<"goalActivities">>();
  const [activityKey, setActivityKey] = createSignal(crypto.randomUUID());
  const revisionData = createQuery(api.progress.revisions, () =>
    history()
      ? { workspaceId: props.workspaceId, activityId: history()! }
      : "skip",
  );
  const goals = () => data()?.goals ?? [];
  const active = () => goals().filter((goal) => !goal.closed);
  const tasks = () =>
    items.activeItems.filter(
      (item) => item.workspaceId === props.workspaceId && item.type === "Task",
    );

  return (
    <Card title="Goals and habits">
      <Feedback operations={operations} />
      <For
        each={goals()}
        keyed={(goal) => goal._id}
        fallback={
          <p class="collab-empty">
            No goals yet. Add a goal to start tracking your progress.
          </p>
        }
      >
        {(goal) => (
          <details>
            <summary>
              {goal().title} · {goal().current}/{goal().target} {goal().unit}
              {goal().closed ? " · Closed" : ""}
            </summary>
            <p>
              Your contribution {goal().personal} {goal().unit}
              {goal().parentId
                ? " · Milestone of " +
                  goals().find((entry) => entry._id === goal().parentId)?.title
                : ""}
            </p>
            <Show when={(goal().targetHistory?.length ?? 0) > 1}>
              <details>
                <summary>Target changes</summary>
                <For each={goal().targetHistory ?? []}>
                  {(change) => (
                    <p>
                      {new Date(change.at).toLocaleDateString()} ·{" "}
                      {change.target} {goal().unit}
                    </p>
                  )}
                </For>
              </details>
            </Show>
            <For
              each={tasks().filter((item) => item.goalId === goal()._id)}
              keyed={(item) => item._id}
            >
              {(item) => (
                <div data-motion-key={item()._id} class="collab-row">
                  <button
                    type="button"
                    onClick={() => panel.openItem(item()._id)}
                  >
                    {item().title}
                  </button>
                  <small>{item().status}</small>
                </div>
              )}
            </For>
            <Show when={props.canManage}>
              <form
                class="collab-form"
                onSubmit={operations.submit(
                  (data) =>
                    addGoal({
                      workspaceId: props.workspaceId,
                      id: goal()._id,
                      title: field(data, "title"),
                      unit: goal().unit,
                      target: Number(field(data, "target")),
                      dueDate: field(data, "due") || undefined,
                      parentId: goal().parentId,
                      closed: data.has("closed"),
                    }),
                  false,
                )}
              >
                <label>
                  Title
                  <input name="title" value={goal().title} required />
                </label>
                <label>
                  Target
                  <input
                    name="target"
                    type="number"
                    value={goal().target}
                    step="any"
                    min="0.000001"
                    required
                  />
                </label>
                <label>
                  Deadline
                  <input name="due" type="date" value={goal().dueDate} />
                </label>
                <label>
                  <input
                    name="closed"
                    type="checkbox"
                    defaultChecked={goal().closed}
                  />{" "}
                  Closed
                </label>
                <button disabled={operations.pending()}>Save goal</button>
              </form>
            </Show>
          </details>
        )}
      </For>
      <details>
        <summary>Add goal or milestone</summary>
        <form
          class="collab-form"
          onSubmit={operations.submit((data) =>
            addGoal({
              workspaceId: props.workspaceId,
              title: field(data, "title"),
              unit: field(data, "unit"),
              target: Number(field(data, "target")),
              dueDate: field(data, "deadline") || undefined,
              parentId: (field(data, "parent") as Id<"goals">) || undefined,
            }),
          )}
        >
          <label>
            Title
            <input name="title" required maxlength={80} />
          </label>
          <label>
            Unit
            <input name="unit" required maxlength={30} placeholder="minutes" />
          </label>
          <label>
            Target
            <input
              name="target"
              type="number"
              step="any"
              min="0.000001"
              required
            />
          </label>
          <label>
            Deadline
            <input type="date" name="deadline" />
          </label>
          <label>
            Parent goal
            <select name="parent">
              <option value="">Top-level goal</option>
              <For
                each={active().filter((goal) => !goal.parentId)}
                keyed={(goal) => goal._id}
              >
                {(goal) => <option value={goal()._id}>{goal().title}</option>}
              </For>
            </select>
          </label>
          <button disabled={operations.pending()}>Add goal</button>
        </form>
      </details>
      <details>
        <summary>Link a Task to a goal</summary>
        <form
          class="collab-form"
          onSubmit={operations.submit((data) =>
            linkTask({
              workspaceId: props.workspaceId,
              itemId: field(data, "task") as Id<"items">,
              goalId: (field(data, "goal") as Id<"goals">) || undefined,
            }),
          )}
        >
          <label>
            Task
            <select name="task" required>
              <option value="">Choose Task</option>
              <For each={tasks()} keyed={(item) => item._id}>
                {(item) => <option value={item()._id}>{item().title}</option>}
              </For>
            </select>
          </label>
          <label>
            Goal
            <select name="goal">
              <option value="">Unlink</option>
              <For each={active()} keyed={(goal) => goal._id}>
                {(goal) => <option value={goal()._id}>{goal().title}</option>}
              </For>
            </select>
          </label>
          <button disabled={operations.pending()}>Save link</button>
        </form>
      </details>
      <h4>Habits this week</h4>
      <For
        each={data()?.habits ?? []}
        keyed={(habit) => habit._id}
        fallback={<p>No habits yet.</p>}
      >
        {(habit) => (
          <details>
            <summary>
              <strong>{habit().title}</strong> · {habit().daysMet}/
              {habit().daysPerWeek} days
            </summary>
            <p>
              {habit().target} {habit().unit} per day
            </p>
            <Show when={habit().marks.length}>
              <p>
                {habit()
                  .marks.map((mark) => mark.date + " · " + mark.state)
                  .join(", ")}
              </p>
            </Show>
            <form
              class="collab-form"
              onSubmit={operations.submit((form) => {
                const value = field(form, "state");
                return markHabit({
                  workspaceId: props.workspaceId,
                  habitId: habit()._id,
                  date: field(form, "date"),
                  state:
                    value === "rest" || value === "skip" ? value : undefined,
                });
              }, false)}
            >
              <label>
                Date
                <input
                  name="date"
                  type="date"
                  value={localDateKey()}
                  required
                />
              </label>
              <label>
                Day mark
                <select name="state">
                  <option value="rest">Rest</option>
                  <option value="skip">Skip</option>
                  <option value="">Clear</option>
                </select>
              </label>
              <button disabled={operations.pending()}>Save day mark</button>
            </form>
            <Show when={props.canManage || habit().ownerId === data()?.me}>
              <form
                class="collab-form"
                onSubmit={operations.submit(
                  (form) =>
                    addHabit({
                      workspaceId: props.workspaceId,
                      id: habit()._id,
                      title: field(form, "name"),
                      unit: habit().unit,
                      target: Number(field(form, "target")),
                      daysPerWeek: Number(field(form, "days")),
                      goalIds: form
                        .getAll("goals")
                        .map(String) as Id<"goals">[],
                      archived: form.has("archive"),
                    }),
                  false,
                )}
              >
                <label>
                  Name
                  <input
                    name="name"
                    value={habit().title}
                    required
                    maxlength={80}
                  />
                </label>
                <label>
                  Daily target
                  <input
                    name="target"
                    type="number"
                    value={habit().target}
                    step="any"
                    min="0.000001"
                    required
                  />
                </label>
                <label>
                  Days per week
                  <input
                    name="days"
                    type="number"
                    value={habit().daysPerWeek}
                    min={1}
                    max={7}
                    required
                  />
                </label>
                <fieldset>
                  <legend>Linked goals</legend>
                  <For
                    each={active().filter((goal) => goal.unit === habit().unit)}
                    keyed={(goal) => goal._id}
                  >
                    {(goal) => (
                      <label>
                        <input
                          type="checkbox"
                          name="goals"
                          value={goal()._id}
                          defaultChecked={habit().goalIds.includes(goal()._id)}
                        />
                        {goal().title}
                      </label>
                    )}
                  </For>
                </fieldset>
                <label>
                  <input type="checkbox" name="archive" /> Archive habit
                </label>
                <button disabled={operations.pending()}>Save habit</button>
              </form>
            </Show>
          </details>
        )}
      </For>
      <details>
        <summary>Add habit</summary>
        <form
          class="collab-form"
          onSubmit={operations.submit((data) =>
            addHabit({
              workspaceId: props.workspaceId,
              title: field(data, "title"),
              unit: field(data, "unit"),
              target: Number(field(data, "target")),
              daysPerWeek: Number(field(data, "frequency")),
              goalIds: data.getAll("goals").map(String) as Id<"goals">[],
            }),
          )}
        >
          <label>
            Name
            <input name="title" required maxlength={80} />
          </label>
          <label>
            Unit
            <input name="unit" required maxlength={30} />
          </label>
          <label>
            Daily target
            <input
              name="target"
              type="number"
              step="any"
              min="0.000001"
              required
            />
          </label>
          <label>
            Days per week
            <input
              name="frequency"
              type="number"
              min={1}
              max={7}
              value={5}
              required
            />
          </label>
          <label>
            Goals in the same unit
            <select name="goals" multiple>
              <For each={active()} keyed={(goal) => goal._id}>
                {(goal) => (
                  <option value={goal()._id}>
                    {goal().title} ({goal().unit})
                  </option>
                )}
              </For>
            </select>
          </label>
          <button disabled={operations.pending()}>Add habit</button>
        </form>
      </details>
      <details>
        <summary>Log activity</summary>
        <form
          class="collab-form"
          onSubmit={operations.submit(async (data) => {
            await log({
              workspaceId: props.workspaceId,
              key: activityKey(),
              habitId: (field(data, "habit") as Id<"habits">) || undefined,
              goalId: (field(data, "goal") as Id<"goals">) || undefined,
              itemId: (field(data, "item") as Id<"items">) || undefined,
              date: field(data, "date"),
              value: Number(field(data, "value")),
              mode:
                field(data, "mode") === "absolute" ? "absolute" : "increment",
            });
            setActivityKey(crypto.randomUUID());
          })}
        >
          <label>
            Habit
            <select name="habit">
              <option value="">None</option>
              <For each={data()?.habits ?? []} keyed={(habit) => habit._id}>
                {(habit) => (
                  <option value={habit()._id}>
                    {habit().title} ({habit().unit})
                  </option>
                )}
              </For>
            </select>
          </label>
          <label>
            Goal
            <select name="goal">
              <option value="">Use linked goals only</option>
              <For each={active()} keyed={(goal) => goal._id}>
                {(goal) => (
                  <option value={goal()._id}>
                    {goal().title} ({goal().unit})
                  </option>
                )}
              </For>
            </select>
          </label>
          <label>
            Related Task
            <select name="item">
              <option value="">None</option>
              <For each={tasks()} keyed={(task) => task._id}>
                {(task) => <option value={task()._id}>{task().title}</option>}
              </For>
            </select>
          </label>
          <label>
            Date
            <input type="date" name="date" value={localDateKey()} required />
          </label>
          <label>
            Amount
            <input type="number" name="value" step="any" min={0} required />
          </label>
          <Show when={!props.timezone}>
            <label>
              Goal reading
              <select name="mode">
                <option value="increment">Add amount</option>
                <option value="absolute">Set private goal total</option>
              </select>
            </label>
          </Show>
          <button disabled={operations.pending()}>Log activity</button>
        </form>
      </details>
      <details>
        <summary>Recent activity and corrections</summary>
        <For
          each={data()?.recent ?? []}
          keyed={(entry) => entry._id}
          fallback={<p>No activity recorded.</p>}
        >
          {(entry) => (
            <div data-motion-key={entry()._id} class="collab-row">
              <span>
                {entry().date} · {entry().value} {entry().unit}
                {entry().voided ? " · Voided" : ""}
              </span>
              <button
                type="button"
                onClick={() =>
                  setHistory(
                    history() === entry()._id ? undefined : entry()._id,
                  )
                }
              >
                History
              </button>
              <Show when={entry().profileId === data()?.me || props.canManage}>
                <form
                  class="collab-form"
                  onSubmit={operations.submit(
                    (form) =>
                      correct({
                        workspaceId: props.workspaceId,
                        activityId: entry()._id,
                        value: Number(field(form, "value")),
                        voided: form.has("void"),
                      }),
                    false,
                  )}
                >
                  <label>
                    Correct amount
                    <input
                      name="value"
                      type="number"
                      step="any"
                      min={entry().mode === "absolute" ? 0 : 0.000001}
                      value={entry().value}
                      required
                    />
                  </label>
                  <label>
                    <input
                      name="void"
                      type="checkbox"
                      defaultChecked={entry().voided}
                    />{" "}
                    Void
                  </label>
                  <button disabled={operations.pending()}>
                    Save correction
                  </button>
                </form>
              </Show>
              <Show when={entry()._id === history()}>
                <For
                  each={revisionData() ?? []}
                  keyed={(row) => row._id}
                  fallback={<small>No corrections.</small>}
                >
                  {(row) => (
                    <small>
                      {new Date(row().at).toLocaleString()} · {row().previous} →{" "}
                      {row().current}
                      {row().voided ? " · Voided" : ""}
                    </small>
                  )}
                </For>
              </Show>
            </div>
          )}
        </For>
      </details>
    </Card>
  );
}

function Recurring(props: WorkspaceScope) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const data = createQuery(api.recurrence.list, () => ({
    workspaceId: props.workspaceId,
  }));
  const control = createMutation(api.recurrence.control);
  const save = createMutation(api.recurrence.save);
  const operations = useOperation();
  const [selected, setSelected] = createSignal("");
  const [configuring, setConfiguring] = createSignal(false);
  const row = () => data()?.find((schedule) => schedule.itemId === selected());
  const eligible = () =>
    items.activeItems.filter(
      (item) =>
        item.workspaceId === props.workspaceId &&
        ["Task", "Event", "Income", "Expense"].includes(item.type ?? ""),
    );

  return (
    <Card title="Recurring Items">
      <Feedback operations={operations} />
      <For
        each={data() ?? []}
        keyed={(schedule) => schedule._id}
        fallback={
          <p class="collab-empty">
            Nothing repeats yet.{" "}
            {props.canManage
              ? "Choose an item to set up a schedule."
              : "Schedules set by a manager will appear here."}
          </p>
        }
      >
        {(schedule) => (
          <details>
            <summary>
              {schedule().title} · {schedule().state}
              {schedule().nextDate ? " · next " + schedule().nextDate : ""}
            </summary>
            <Show when={schedule().error}>
              <Notice >{schedule().error}</Notice>
            </Show>
            <For
              each={schedule().occurrences}
              keyed={(occurrence) => occurrence._id}
            >
              {(entry) => (
                <div class="collab-row">
                  <button
                    type="button"
                    onClick={() =>
                      panel.openItem(
                        entry().itemId,
                        entry().state === "skipped" ? "archived" : "view",
                      )
                    }
                  >
                    {entry().date}
                  </button>
                  <small>{entry().state}</small>
                </div>
              )}
            </For>
            <Show when={props.canManage}>
              <div class="collab-actions">
                <button
                  type="button"
                  onClick={() => {
                    setSelected(schedule().itemId);
                    setConfiguring(true);
                  }}
                >
                  Edit schedule
                </button>
                <For each={["pause", "resume", "skip", "end"] as const}>
                  {(action) => (
                    <button
                      type="button"
                      disabled={
                        operations.pending() ||
                        (action === "skip" && !schedule().currentItemId)
                      }
                      onClick={() =>
                        void operations.run(() =>
                          control({ scheduleId: schedule()._id, action }),
                        )
                      }
                    >
                      {action}
                    </button>
                  )}
                </For>
              </div>
              <form
                class="collab-form"
                onSubmit={operations.submit((data) =>
                  control({
                    scheduleId: schedule()._id,
                    action: "snooze",
                    date: field(data, "date"),
                  }),
                )}
              >
                <label>
                  Snooze until
                  <input name="date" type="date" required />
                </label>
                <button disabled={operations.pending()}>Snooze</button>
              </form>
            </Show>
          </details>
        )}
      </For>
      <Show when={props.canManage}>
        <button
          type="button"
          class="primary-action"
          disabled={!eligible().length}
          onClick={() => {
            setSelected("");
            setConfiguring(true);
          }}
        >
          <Icon name="plus" size={16} /> Set up a repeat
        </button>
        <Show when={!eligible().length}>
          <p>Create a task or event first.</p>
        </Show>
        <RetainedShow when={configuring()}>
          <WorkspaceDialog
            title="Repeat an item"
            pending={operations.pending()}
            onClose={() => setConfiguring(false)}
          >
            <Feedback operations={operations} />
            <label class="collab-source-label">
              Item to repeat
              <select
                value={selected()}
                onChange={(event) => setSelected(event.currentTarget.value)}
              >
                <option value="">Choose Item</option>
                <For each={eligible()} keyed={(item) => item._id}>
                  {(item) => <option value={item()._id}>{item().title}</option>}
                </For>
              </select>
            </label>
            <Show when={selected()} keyed>
              {(itemId) => (
                <form
                  class="space-form"
                  onSubmit={operations.submit(async (data) => {
                    await save({
                      itemId: itemId as Id<"items">,
                      frequency: field(
                        data,
                        "frequency",
                      ) as Doc<"recurrenceSchedules">["frequency"],
                      mode:
                        field(data, "mode") === "completion"
                          ? "completion"
                          : "calendar",
                      interval: Number(field(data, "interval")),
                      weekdays: data.getAll("day").map(Number),
                      timezone: field(data, "timezone"),
                      anchor: field(data, "anchor"),
                      endDate: field(data, "end") || undefined,
                    });
                    setConfiguring(false);
                  }, false)}
                >
                  <label>
                    Repeat
                    <select name="frequency" value={row()?.frequency ?? "days"}>
                      <option value="days">Every N days</option>
                      <option value="weekdays">Selected weekdays</option>
                      <option value="weeks">Every N weeks</option>
                      <option value="months">Every N months</option>
                    </select>
                  </label>
                  <label>
                    Interval
                    <input
                      type="number"
                      min={1}
                      max={365}
                      name="interval"
                      value={row()?.interval ?? 1}
                      required
                    />
                  </label>
                  <label>
                    Mode
                    <select name="mode" value={row()?.mode ?? "calendar"}>
                      <option value="calendar">Calendar</option>
                      <Show
                        when={
                          eligible().find((item) => item._id === itemId)
                            ?.type !== "Event"
                        }
                      >
                        <option value="completion">After completion</option>
                      </Show>
                    </select>
                  </label>
                  <fieldset class="space-assignee-picker">
                    <legend>Selected weekdays</legend>
                    <For
                      each={["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]}
                    >
                      {(name, index) => (
                        <label>
                          <input
                            type="checkbox"
                            name="day"
                            value={index()}
                            defaultChecked={row()?.weekdays.includes(index())}
                          />
                          {name}
                        </label>
                      )}
                    </For>
                  </fieldset>
                  <label>
                    Time zone
                    <input
                      name="timezone"
                      value={
                        row()?.timezone ??
                        props.timezone ??
                        Intl.DateTimeFormat().resolvedOptions().timeZone
                      }
                      required
                    />
                  </label>
                  <label>
                    Start
                    <input
                      name="anchor"
                      type="date"
                      value={
                        row()?.anchor ??
                        eligible().find((item) => item._id === itemId)
                          ?.dueDate ??
                        localDateKey()
                      }
                      required
                    />
                  </label>
                  <label>
                    End
                    <input name="end" type="date" value={row()?.endDate} />
                  </label>
                  <footer>
                    <button
                      type="button"
                      disabled={operations.pending()}
                      onClick={() => setConfiguring(false)}
                    >
                      Cancel
                    </button>
                    <button
                      class="primary-action"
                      disabled={operations.pending()}
                    >
                      Save schedule
                    </button>
                  </footer>
                </form>
              )}
            </Show>
          </WorkspaceDialog>
        </RetainedShow>
      </Show>
    </Card>
  );
}

const triggers = {
  scheduled: "On schedule",
  created: "Item created",
  completed: "Task completed",
  due: "Task due",
  inactive: "Inactive Task",
  goal: "Goal reached",
  habit: "Habit target met",
} as const;
const effects = {
  reminder: "Add in-app reminder",
  task: "Create Task",
  priority: "Set high priority",
} as const;

function Automation(props: WorkspaceScope) {
  const items = useItems();
  const data = createQuery(api.automations.list, () => ({
    workspaceId: props.workspaceId,
  }));
  const save = createMutation(api.automations.save);
  const enable = createMutation(api.automations.enable);
  const remove = createMutation(api.automations.remove);
  const retry = createMutation(api.automations.retry);
  const operations = useOperation();
  const [editing, setEditing] = createSignal<Id<"automationRules">>();
  const [draftTrigger, setDraftTrigger] =
    createSignal<keyof typeof triggers>("due");
  const [draftAction, setDraftAction] =
    createSignal<keyof typeof effects>("reminder");
  const selected = () => data()?.rules.find((rule) => rule._id === editing());

  return (
    <Card title="Automations">
      <Feedback operations={operations} />
      <For
        each={data()?.rules ?? []}
        keyed={(rule) => rule._id}
        fallback={
          <p class="collab-empty">
            No rules yet. Create one to automate a little of your day.
          </p>
        }
      >
        {(rule) => (
          <div data-motion-key={rule()._id} class="collab-row">
            <span>
              <strong>{rule().name}</strong>{" "}
              <small>
                {triggers[rule().trigger]} · {effects[rule().action]} ·{" "}
                {rule().enabled ? "Enabled" : "Paused"}
              </small>
            </span>
            <Show when={props.canManage}>
              <div class="collab-actions">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(rule()._id);
                    setDraftTrigger(rule().trigger);
                    setDraftAction(rule().action);
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={operations.pending()}
                  onClick={() =>
                    void operations.run(() =>
                      enable({
                        workspaceId: props.workspaceId,
                        ruleId: rule()._id,
                        enabled: !rule().enabled,
                      }),
                    )
                  }
                >
                  {rule().enabled ? "Pause" : "Enable"}
                </button>
                <button
                  type="button"
                  disabled={operations.pending()}
                  onClick={() => {
                    if (window.confirm("Delete this automation rule?"))
                      void operations.run(() =>
                        remove({
                          workspaceId: props.workspaceId,
                          ruleId: rule()._id,
                        }),
                      );
                  }}
                >
                  Delete
                </button>
              </div>
            </Show>
          </div>
        )}
      </For>
      <Show when={props.canManage}>
        <details open={!!editing()}>
          <summary>
            {editing() ? "Edit automation" : "Create automation"}
          </summary>
          <form
            class="collab-form"
            onSubmit={operations.submit(async (data) => {
              await save({
                workspaceId: props.workspaceId,
                id: editing(),
                name: field(data, "name"),
                title: field(data, "title"),
                trigger: draftTrigger(),
                action: draftAction(),
                interval: Number(field(data, "interval")),
                areaId: (field(data, "area") as Id<"areas">) || undefined,
                typeFilter:
                  (field(
                    data,
                    "type",
                  ) as Doc<"automationRules">["typeFilter"]) || undefined,
                statusFilter:
                  (field(
                    data,
                    "status",
                  ) as Doc<"automationRules">["statusFilter"]) || undefined,
                tagFilters: field(data, "tags")
                  .split(",")
                  .map((part) => part.trim())
                  .filter(Boolean),
              });
              setEditing(undefined);
            })}
          >
            <label>
              Rule name
              <input
                name="name"
                value={selected()?.name}
                required
                maxlength={80}
              />
            </label>
            <label>
              Trigger
              <select
                value={draftTrigger()}
                onChange={(event) =>
                  setDraftTrigger(
                    event.currentTarget.value as keyof typeof triggers,
                  )
                }
              >
                <For each={Object.entries(triggers)}>
                  {([key, label]) => <option value={key}>{label}</option>}
                </For>
              </select>
            </label>
            <label>
              Action
              <select
                value={draftAction()}
                onChange={(event) =>
                  setDraftAction(
                    event.currentTarget.value as keyof typeof effects,
                  )
                }
              >
                <For each={Object.entries(effects)}>
                  {([key, label]) => <option value={key}>{label}</option>}
                </For>
              </select>
            </label>
            <label>
              New Item title
              <input
                name="title"
                value={selected()?.title ?? "Follow up: {{title}}"}
                required
                maxlength={240}
              />
            </label>
            <label>
              Days for scheduled or inactive rules
              <input
                name="interval"
                type="number"
                min={1}
                max={365}
                value={selected()?.interval ?? 1}
                required
              />
            </label>
            <label>
              Area
              <select name="area" value={selected()?.areaId ?? ""}>
                <option value="">Any Area</option>
                <For
                  each={items
                    .areas()
                    .filter((area) => area.workspaceId === props.workspaceId)}
                  keyed={(area) => area._id}
                >
                  {(area) => <option value={area()._id}>{area().name}</option>}
                </For>
              </select>
            </label>
            <Show
              when={["created", "completed", "due", "inactive"].includes(
                draftTrigger(),
              )}
            >
              <label>
                Item type
                <select name="type" value={selected()?.typeFilter ?? ""}>
                  <option value="">Any type</option>
                  <For each={["Task", "Note", "Event", "Expense", "Income"]}>
                    {(type) => <option value={type}>{type}</option>}
                  </For>
                </select>
              </label>
              <label>
                Task status
                <select name="status" value={selected()?.statusFilter ?? ""}>
                  <option value="">Any status</option>
                  <For each={["Todo", "In Progress", "Done"]}>
                    {(status) => <option value={status}>{status}</option>}
                  </For>
                </select>
              </label>
              <label>
                Required tags
                <input
                  name="tags"
                  value={selected()?.tagFilters?.join(", ")}
                  placeholder="waiting, client"
                />
              </label>
            </Show>
            <p class="collab-muted">
              {triggers[draftTrigger()]} → {effects[draftAction()]}. Saved rules
              start paused.
            </p>
            <button disabled={operations.pending()}>Save paused rule</button>
            <Show when={editing()}>
              <button type="button" onClick={() => setEditing(undefined)}>
                Cancel edit
              </button>
            </Show>
          </form>
        </details>
      </Show>
      <details>
        <summary>Run history</summary>
        <For
          each={data()?.runs ?? []}
          keyed={(entry) => entry._id}
          fallback={<p>No runs yet.</p>}
        >
          {(run) => (
            <div class="collab-row">
              <span>
                {data()?.rules.find((rule) => rule._id === run().ruleId)
                  ?.name ?? "Deleted rule"}{" "}
                · {run().state} · {new Date(run().at).toLocaleString()}
              </span>
              <Show when={run().error}>
                <small>{run().error}</small>
              </Show>
              <Show when={props.canManage && run().state === "failed"}>
                <button
                  type="button"
                  disabled={operations.pending()}
                  onClick={() =>
                    void operations.run(() =>
                      retry({
                        workspaceId: props.workspaceId,
                        runId: run()._id,
                      }),
                    )
                  }
                >
                  Retry
                </button>
              </Show>
            </div>
          )}
        </For>
      </details>
    </Card>
  );
}
