import { createMemo, createSignal, For, Show, untrack } from "solid-js";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { createMutation } from "../../convex";
import { Icon } from "../../Icon";
import { useItems, type ItemView } from "../items/context";
import { dateFromKey, localDateKey, workspaceDateKey } from "../items/dates";
import { useItemPanelRoute } from "../items/routing";
import {
  Feedback,
  field,
  useClock,
  useOperation,
  WorkspaceDialog,
  type Team,
} from "./ui";

import { createRegionRef } from "../../components/ui/motion/feedback";

const views = ["Day", "Week", "Month"] as const;

export function WorkspaceCalendar(props: {
  workspaceId: Id<"workspaces">;
  team: Team;
  assignments: Doc<"taskAssignments">[];
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const now = useClock();
  const today = () => workspaceDateKey(now(), props.team.timezone);
  const [date, setDate] = createSignal(untrack(today));
  const [view, setView] = createSignal<(typeof views)[number]>("Week");
  const regionRef = createRegionRef(
    () => view() + "/" + date() + "/" + member(),
  );
  const [member, setMember] = createSignal("");
  const entries = (item: ItemView) => {
    const ids = props.assignments
      .filter(
        (row) =>
          row.itemId === item._id &&
          (row.state === "pending" || row.state === "done"),
      )
      .map((row) => row.profileId);
    if (item.eventMemberId) ids.push(item.eventMemberId);
    return props.team.members.filter((row) => ids.includes(row.profileId));
  };
  const indexed = createMemo(() => {
    const result = new Map<string, ItemView[]>();
    const datedEvents = new Set(
      items.activeItems
        .filter(
          (item) =>
            item.workspaceId === props.workspaceId &&
            item.type === "Event" &&
            item.dueDate,
        )
        .map((item) => item._id),
    );
    for (const item of items.activeItems) {
      if (item.workspaceId !== props.workspaceId || !item.dueDate) continue;
      if (
        item.type === "Note" &&
        item.parentId &&
        datedEvents.has(item.parentId)
      )
        continue;
      if (
        member() &&
        (member() === "shared"
          ? entries(item).length > 0
          : !entries(item).some((row) => row.profileId === member()))
      )
        continue;
      const day = result.get(item.dueDate) ?? [];
      day.push(item);
      result.set(item.dueDate, day);
    }
    for (const day of result.values()) {
      day.sort(
        (a, b) =>
          (a.startsAt ?? 0) - (b.startsAt ?? 0) ||
          a.title.localeCompare(b.title),
      );
    }
    return result;
  });
  const days = createMemo(() => {
    const anchor = dateFromKey(date());
    if (view() === "Day") return [date()];
    if (view() === "Month") anchor.setDate(1);
    anchor.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7));
    return Array.from({ length: view() === "Month" ? 42 : 7 }, (_, offset) => {
      const day = new Date(anchor);
      day.setDate(day.getDate() + offset);
      return localDateKey(day);
    });
  });
  const period = () => {
    const format = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    if (view() === "Day") return format.format(dateFromKey(date()));
    if (view() === "Month")
      return dateFromKey(date()).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });
    return format.formatRange(dateFromKey(days()[0]), dateFromKey(days()[6]));
  };
  const step = (delta: number) => {
    const day = dateFromKey(date());
    if (view() === "Month") day.setMonth(day.getMonth() + delta, 1);
    else day.setDate(day.getDate() + delta * (view() === "Week" ? 7 : 1));
    setDate(localDateKey(day));
  };
  const clock = (stamp: number) =>
    new Intl.DateTimeFormat(undefined, {
      timeZone: props.team.timezone,
      hour: "numeric",
      minute: "2-digit",
    }).format(stamp);

  return (
    <section class="space-surface">
      <header class="space-section-head">
        <div>
          <h3>Calendar</h3>
          <p>{props.team.timezone.replaceAll("_", " ")}</p>
        </div>
        <button
          type="button"
          class="primary-action"
          onClick={() => panel.createItem({ date: date(), type: "Event" })}
        >
          <Icon name="plus" size={17} /> Add event
        </button>
      </header>
      <div class="space-calendar-bar">
        <div class="collab-actions">
          <button type="button" onClick={() => setDate(today())}>
            Today
          </button>
          <button
            type="button"
            aria-label="Previous period"
            onClick={() => step(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next period"
            onClick={() => step(1)}
          >
            ›
          </button>
          <strong aria-live="polite">{period()}</strong>
        </div>
        <div class="collab-actions">
          <select
            aria-label="Filter by person"
            value={member()}
            onChange={(event) => setMember(event.currentTarget.value)}
          >
            <option value="">Everyone</option>
            <option value="shared">Workspace entries</option>
            <For each={props.team.members} keyed={(row) => row.profileId}>
              {(row) => <option value={row().profileId}>@{row().name}</option>}
            </For>
          </select>
          <select
            aria-label="Calendar view"
            value={view()}
            onChange={(event) =>
              setView(event.currentTarget.value as (typeof views)[number])
            }
          >
            <For each={views}>
              {(value) => <option value={value}>{value}</option>}
            </For>
          </select>
        </div>
      </div>
      <div
        ref={regionRef}
        class="space-calendar-grid"
        data-view={view().toLowerCase()}
        aria-label={`Calendar for ${period()}`}
      >
        <For each={days()}>
          {(day) => (
            <section
              class={[
                "space-calendar-day",
                {
                  "is-today": today() === day,
                  "outside-month":
                    view() === "Month" &&
                    day.slice(0, 7) !== date().slice(0, 7),
                },
              ]}
            >
              <header>
                <time datetime={day}>
                  {dateFromKey(day).toLocaleDateString(undefined, {
                    weekday: "short",
                    day: "numeric",
                  })}
                </time>
                <button
                  type="button"
                  aria-label={`Add event on ${day}`}
                  onClick={() => panel.createItem({ date: day, type: "Event" })}
                >
                  <Icon name="plus" size={14} />
                </button>
              </header>
              <For each={indexed().get(day) ?? []} keyed={(item) => item._id}>
                {(item) => (
                  <button
                    data-motion-key={item()._id}
                    type="button"
                    class="space-calendar-entry"
                    title={item().title}
                    onClick={() => panel.openItem(item()._id)}
                  >
                    <For
                      each={entries(item())}
                      fallback={
                        <i
                          class="collab-dot"
                          style={{ "background-color": "#c2641c" }}
                        />
                      }
                    >
                      {(person) => (
                        <i
                          title={person.name}
                          class="collab-dot"
                          style={{ "background-color": person.color }}
                        />
                      )}
                    </For>
                    <span>
                      {item().startsAt ? clock(item().startsAt!) + " " : ""}
                      {item().title}
                    </span>
                  </button>
                )}
              </For>
              <Show when={view() === "Day" && !indexed().get(day)?.length}>
                <p class="collab-muted">Nothing scheduled.</p>
              </Show>
            </section>
          )}
        </For>
      </div>
    </section>
  );
}

function datetimeInput(stamp?: number) {
  if (stamp === undefined) return "";
  const date = new Date(stamp);
  return `${localDateKey(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function ScheduleItemDialog(props: {
  item: ItemView;
  team: Team;
  onClose: () => void;
}) {
  const operations = useOperation();
  const save = createMutation(api.collaboration.scheduleEvent);
  const [timed, setTimed] = createSignal(
    untrack(() => props.item.startsAt !== undefined),
  );
  return (
    <WorkspaceDialog
      title={props.item.dueDate ? "Change schedule" : "Add to the calendar"}
      pending={operations.pending()}
      onClose={props.onClose}
    >
      <p>{props.item.title}</p>
      <Feedback operations={operations} />
      <form
        class="space-form"
        onSubmit={operations.submit(async (data) => {
          const start = field(data, "start");
          const end = field(data, "end");
          const startsAt = start ? new Date(start).getTime() : undefined;
          await save({
            itemId: props.item._id,
            date:
              startsAt === undefined
                ? field(data, "date")
                : workspaceDateKey(startsAt, props.team.timezone),
            startsAt,
            endsAt: end ? new Date(end).getTime() : undefined,
            eventMemberId:
              (field(data, "member") as Id<"profiles">) || undefined,
          });
          props.onClose();
        }, false)}
      >
        <label class="space-check">
          <input
            type="checkbox"
            checked={timed()}
            onChange={(event) => setTimed(event.currentTarget.checked)}
          />{" "}
          Set a start and end time
        </label>
        <Show
          when={timed()}
          fallback={
            <label>
              Date
              <input
                name="date"
                type="date"
                value={
                  props.item.dueDate ??
                  workspaceDateKey(Date.now(), props.team.timezone)
                }
                required
              />
            </label>
          }
        >
          <label>
            Start (your time zone)
            <input
              name="start"
              type="datetime-local"
              value={datetimeInput(props.item.startsAt)}
              required
            />
          </label>
          <label>
            End (optional)
            <input
              name="end"
              type="datetime-local"
              value={datetimeInput(props.item.endsAt)}
            />
          </label>
        </Show>
        <Show when={props.item.type === "Event"}>
          <label>
            Calendar colour
            <select name="member" value={props.item.eventMemberId ?? ""}>
              <option value="">Workspace colour</option>
              <For
                each={props.team.members}
                keyed={(person) => person.profileId}
              >
                {(person) => (
                  <option value={person().profileId}>@{person().name}</option>
                )}
              </For>
            </select>
          </label>
        </Show>
        <footer>
          <button
            type="button"
            disabled={operations.pending()}
            onClick={props.onClose}
          >
            Cancel
          </button>
          <button class="primary-action" disabled={operations.pending()}>
            Save schedule
          </button>
        </footer>
      </form>
    </WorkspaceDialog>
  );
}
