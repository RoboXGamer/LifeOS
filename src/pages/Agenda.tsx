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
  const selected = () =>
    week().includes(picked() ?? "") ? picked()! : today();
  const [filters, showFilters] = createSignal(false);
  const [kind, setKind] = createSignal("All");
  const [hideDone, setHideDone] = createSignal(false);
  const week = createMemo(() =>
    Array.from({ length: 7 }, (_, i) =>
      shift(today(), i - ((dateFromKey(today()).getDay() + 6) % 7)),
    ),
  );
  const source = createQuery(api.items.listAgenda, () => {
    const workspaceId = workspace.state.activeWorkspaceId;
    return workspaceId ? { workspaceId, date: today() } : "skip";
  });
  const groups = createMemo(() => {
    const days = new Map<string, ItemView[]>([[selected(), []]]);
    const late: ItemView[] = [];
    const active = new Map(items.activeItems.map((row) => [row._id, row]));
    for (const row of source() ?? []) {
      const item = active.get(row._id) ?? row;
      if (
        !item.dueDate ||
        (kind() !== "All" && item.type !== kind()) ||
        (hideDone() && item.status === "Done")
      )
        continue;
      if (item.dueDate < today()) {
        if (
          item.type === "Task" &&
          item.status !== "Done" &&
          item.dueDate !== selected()
        )
          late.push(item);
        if (item.dueDate !== selected()) continue;
      }
      const list = days.get(item.dueDate) ?? [];
      list.push(item);
      days.set(item.dueDate, list);
    }
    for (const list of days.values())
      list.sort((a, b) => (a.startsAt ?? 0) - (b.startsAt ?? 0));
    return {
      late,
      days,
      dates: [...days.keys()].filter((key) => key !== selected()).sort(),
    };
  });
  const focused = () => groups().days.get(selected()) ?? [];
  const tasks = () => focused().filter((row) => row.type === "Task");
  const label = (date: string) =>
    date === today() ? "Today" : date === shift(today(), 1) ? "Tomorrow" : "";
  function Card(props: { item: ItemView; late?: boolean; timeline?: boolean }) {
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
          <input
            type="checkbox"
            aria-label={`Complete ${row().title}`}
            checked={row().status === "Done"}
            onChange={(e) => {
              const input = e.currentTarget;
              const value = input.checked;
              input.checked = !value;
              void items.setTaskDone(row()._id, value);
            }}
          />
        </Show>
        <button class="ag-open" onClick={() => panel.openItem(row()._id)}>
          <span class="ag-copy">
            <Show when={row().startsAt && (!props.timeline || row().endsAt)}>
              <small>
                {clock.format(row().startsAt)}
                {row().endsAt ? " - " + clock.format(row().endsAt) : ""}
              </small>
            </Show>
            <strong>{row().title}</strong>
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
        <Button variant="secondary" onClick={() => showFilters(!filters())}>
          <Icon name="filter" size={16} />
          Filters{kind() !== "All" || hideDone() ? " (active)" : ""}
        </Button>
        <Button
          variant="primary"
          aria-label="Add item for selected date"
          onClick={() => panel.createItem({ date: selected() })}
        >
          <Icon name="plus" size={16} />
          New Item
        </Button>
      </header>
      <Show when={filters()}>
        <div class="ag-filters">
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
      <nav aria-label="This week">
        <For each={week()}>
          {(date) => (
            <button
              aria-pressed={selected() === date ? "true" : "false"}
              onClick={() => pick(date === today() ? undefined : date)}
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
            <section>
              <h3>
                Overdue <Badge tone="danger">{groups().late.length}</Badge>
              </h3>
              <div class="ag-grid">
                <For each={groups().late} keyed={items.key}>
                  {(r) => <Card item={r()} late />}
                </For>
              </div>
            </section>
          </Show>
          <section>
            <div class="ag-heading">
              <Heading date={selected()} />
              <Show when={tasks().length}>
                <small>
                  {tasks().filter((r) => r.status === "Done").length} /{" "}
                  {tasks().length} done
                </small>
              </Show>
            </div>
            <For
              each={focused()}
              keyed={items.key}
              fallback={
                <div class="ag-empty">
                  <p>
                    {kind() !== "All" || hideDone()
                      ? "No items match these filters."
                      : "Nothing scheduled for this day."}
                  </p>
                  <Button
                    onClick={() => panel.createItem({ date: selected() })}
                  >
                    <Icon name="plus" size={16} />
                    Add item
                  </Button>
                </div>
              }
            >
              {(r) => (
                <div class="ag-line">
                  <time>
                    {r().startsAt ? clock.format(r().startsAt) : "All day"}
                  </time>
                  <Card item={r()} timeline />
                </div>
              )}
            </For>
          </section>
          <For each={groups().dates}>
            {(date) => (
              <section>
                <Heading date={date} />
                <div class="ag-grid">
                  <For each={groups().days.get(date)} keyed={items.key}>
                    {(r) => <Card item={r()} />}
                  </For>
                </div>
              </section>
            )}
          </For>
        </div>
      </Loading>
    </section>
  );
}
