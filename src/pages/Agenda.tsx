import { TaskCompletion } from "../features/items/TaskCompletion";
import { PendingRegion } from "../components/ui";
import {
  For,
  Show,
  Loading,
  createMemo,
  createSignal,
  onSettled,
} from "solid-js";
import { api } from "../../convex/_generated/api";
import { createQuery } from "../convex";
import { Icon } from "../Icon";
import { Badge, Button } from "../components/ui";
import { useItems, type ItemView } from "../features/items/context";
import {
  compactDateLabel,
  dateFromKey,
  localDateKey,
} from "../features/items/dates";
import { itemIcon, itemTypes, dueDateLabel } from "../features/items/types";
import { useItemPanelRoute } from "../features/items/routing";
import { useWorkspaces } from "../features/workspaces/context";
import "./Agenda.css";

function shift(key: string, n: number) {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + n);
  return localDateKey(date);
}
const clock = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" });
const money = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default function Agenda() {
  const workspace = useWorkspaces(),
    items = useItems(),
    panel = useItemPanelRoute();
  const [today, setToday] = createSignal(localDateKey());
  onSettled(() => {
    const timer = setInterval(() => setToday(localDateKey()), 30000);
    return () => clearInterval(timer);
  });
  const [picked, pick] = createSignal<string>();
  const selected = () => picked() ?? today();
  const [filters, showFilters] = createSignal(false);
  const [kind, setKind] = createSignal("All");
  const [hideDone, setHideDone] = createSignal(false);
  const week = createMemo(() =>
    Array.from({ length: 7 }, (_, i) =>
      shift(selected(), i - ((dateFromKey(selected()).getDay() + 6) % 7)),
    ),
  );
  const currentWeek = () => week().includes(today());
  const filtered = () => kind() !== "All" || hideDone();
  const areas = createMemo(
    () => new Map(items.areas().map((area) => [area._id, area.name])),
  );
  const range = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const source = createQuery(api.items.listAgenda, () => {
    const workspaceId = workspace.state.activeWorkspaceId;
    return workspaceId
      ? { workspaceId, date: week()[0], includeOverdue: currentWeek() }
      : "skip";
  });
  const groups = createMemo(() => {
    const days = new Map<string, ItemView[]>([[selected(), []]]);
    const late: ItemView[] = [];
    // Reapply the week boundary after merging optimistic workspace rows.
    for (const item of items.agendaItems(source() ?? [])) {
      if (
        !item.dueDate ||
        (kind() !== "All" && item.type !== kind()) ||
        (hideDone() && item.status === "Done")
      )
        continue;
      if (
        currentWeek() &&
        item.dueDate < today() &&
        item.type === "Task" &&
        item.status !== "Done" &&
        item.dueDate !== selected()
      ) {
        late.push(item);
        continue;
      }
      if (item.dueDate < week()[0] || item.dueDate > week()[6]) continue;
      const list = days.get(item.dueDate) ?? [];
      list.push(item);
      days.set(item.dueDate, list);
    }
    for (const list of days.values())
      list.sort((a, b) => (a.startsAt ?? 0) - (b.startsAt ?? 0));
    late.sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
    return { late, days };
  });
  function choose(date: string, keyboard = false) {
    pick(date === today() ? undefined : date);
    requestAnimationFrame(() => {
      if (keyboard)
        document
          .querySelector<HTMLButtonElement>('.agenda nav [aria-pressed="true"]')
          ?.focus();
      document
        .getElementById("agenda-" + date)
        ?.scrollIntoView({ block: "nearest" });
    });
  }
  const label = (date: string) =>
    date === today() ? "Today" : date === shift(today(), 1) ? "Tomorrow" : "";
  function Card(props: { item: ItemView; late?: boolean }) {
    const row = () => props.item;
    return (
      <article
        data-motion-key={items.key(row())}
        data-drag-item={row()._id}
        draggable={
          row().parentId || row()._id.startsWith("temp-") ? "false" : "true"
        }
        data-type={row().type}
        class={["ag-card", { late: props.late, done: row().status === "Done" }]}
      >
        <Show
          when={row().type === "Task"}
          fallback={
            <span class="ag-symbol">
              <Icon name={itemIcon(row().type)} size={18} />
            </span>
          }
        >
          <TaskCompletion
            title={row().title}
            done={row().status === "Done"}
            disabled={row()._id.startsWith("temp-")}
            onToggle={(done) => items.setTaskDone(row()._id, done)}
            onAssignments={
              row().sharedCompletion
                ? () => panel.openItem(row()._id)
                : undefined
            }
          />
        </Show>
        <button
          class="ag-open"
          disabled={row()._id.startsWith("temp-")}
          onClick={() => panel.openItem(row()._id)}
        >
          <span class="ag-copy">
            <Show when={row().startsAt}>
              <small>
                {clock.format(row().startsAt)}
                {row().endsAt ? " - " + clock.format(row().endsAt) : ""}
              </small>
            </Show>
            <strong>{row().title}</strong>
            <small>
              {row().areaId ? (areas().get(row().areaId!) ?? "Area") : "Inbox"}
            </small>
            <Show when={row().tags.length}>
              <span class="ag-tags">
                <For each={row().tags}>
                  {(tag) => <Badge tone="brand">#{tag}</Badge>}
                </For>
              </span>
            </Show>
          </span>
          <Show when={props.late}>
            <b>{dueDateLabel(row().dueDate)}</b>
          </Show>
          <Show when={row().amount != null}>
            <b class="ag-amount">
              {row().type === "Expense" ? "-" : "+"}
              {money.format(row().amount!)}
            </b>
          </Show>
        </button>
      </article>
    );
  }
  function Heading(props: { date: string }) {
    return (
      <h3>
        <span>
          {label(props.date)}
          <span>
            {label(props.date) ? " / " : ""}
            {compactDateLabel(props.date)}
          </span>
        </span>
      </h3>
    );
  }
  return (
    <section class="agenda">
      <header>
        <h2>Agenda</h2>
        <Button
          variant="secondary"
          aria-expanded={filters() ? "true" : "false"}
          aria-controls="agenda-filters"
          onClick={() => showFilters(!filters())}
        >
          <Icon name="filter" size={16} />
          Filters{kind() !== "All" || hideDone() ? " (active)" : ""}
        </Button>
        <Button
          variant="primary"
          aria-label="Add item for selected date"
          onClick={() => panel.createItem({ date: selected() })}
        >
          <Icon name="plus" size={16} />
          New item
        </Button>
      </header>
      <Show when={filters()}>
        <div id="agenda-filters" class="ag-filters">
          <For each={["All", ...itemTypes]}>
            {(type) => (
              <button
                aria-pressed={kind() === type ? "true" : "false"}
                onClick={() => setKind(type)}
              >
                {type}
              </button>
            )}
          </For>
          <label>
            <input
              type="checkbox"
              checked={hideDone()}
              onChange={(e) => setHideDone(e.currentTarget.checked)}
            />{" "}
            Hide completed
          </label>
        </div>
      </Show>
      <div class="ag-navigation">
        <Button
          size="compact"
          aria-label="Previous week"
          onClick={() => choose(shift(selected(), -7))}
        >
          <Icon name="chevronLeft" size={16} />
        </Button>
        <strong aria-live="polite">
          {range.formatRange(dateFromKey(week()[0]), dateFromKey(week()[6]))}
        </strong>
        <Button
          size="compact"
          aria-label="Next week"
          onClick={() => choose(shift(selected(), 7))}
        >
          <Icon name="chevronRight" size={16} />
        </Button>
        <Button size="compact" onClick={() => choose(today())}>
          Today
        </Button>
      </div>
      <nav aria-label="Agenda week">
        <For each={week()}>
          {(date) => (
            <button
              aria-pressed={selected() === date ? "true" : "false"}
              aria-current={date === today() ? "date" : undefined}
              aria-label={compactDateLabel(date)}
              tabindex={selected() === date ? 0 : -1}
              onKeyDown={(e) => {
                const offset = {
                  ArrowLeft: -1,
                  ArrowRight: 1,
                  ArrowUp: -7,
                  ArrowDown: 7,
                }[e.key];
                if (!offset) return;
                e.preventDefault();
                choose(shift(date, offset), true);
              }}
              onClick={() => choose(date)}
            >
              <span>{weekday.format(dateFromKey(date))}</span>{" "}
              {dateFromKey(date).getDate()}
            </button>
          )}
        </For>
      </nav>
      <Loading fallback={<PendingRegion />}>
        <div class="ag-scroll">
          <Show when={groups().late.length > 0}>
            <details class="ag-overdue">
              <summary>
                Overdue <Badge tone="danger">{groups().late.length}</Badge>
              </summary>
              <div class="ag-grid">
                <For each={groups().late} keyed={items.key}>
                  {(r) => <Card item={r()} late />}
                </For>
              </div>
            </details>
          </Show>
          <For each={week()}>
            {(date) => {
              const rows = () => groups().days.get(date) ?? [];
              const tasks = () => rows().filter((row) => row.type === "Task");
              return (
                <section
                  id={"agenda-" + date}
                  class={{ "ag-selected": selected() === date }}
                >
                  <div class="ag-heading">
                    <Heading date={date} />
                    <Show when={tasks().length}>
                      <small>
                        {tasks().filter((row) => row.status === "Done").length}{" "}
                        / {tasks().length} done
                      </small>
                    </Show>
                  </div>
                  <div class="ag-grid">
                    <For each={rows()} keyed={items.key}>
                      {(row) => <Card item={row()} />}
                    </For>
                  </div>
                  <Show when={date === selected() && !rows().length}>
                    <div class="ag-empty">
                      <p>
                        {filtered()
                          ? "No items match these filters."
                          : "Nothing scheduled for this day."}
                      </p>
                      <Show
                        when={filtered()}
                        fallback={
                          <Button
                            size="compact"
                            onClick={() => panel.createItem({ date })}
                          >
                            <Icon name="plus" size={16} />
                            Add item
                          </Button>
                        }
                      >
                        <Button
                          size="compact"
                          onClick={() => {
                            setKind("All");
                            setHideDone(false);
                            showFilters(false);
                          }}
                        >
                          Clear filters
                        </Button>
                      </Show>
                    </div>
                  </Show>
                </section>
              );
            }}
          </For>
        </div>
      </Loading>
    </section>
  );
}
