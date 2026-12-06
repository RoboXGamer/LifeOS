import { createSignal, For, Show, untrack } from "solid-js";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { createMutation } from "../../convex";
import { useItems, type ItemView } from "../items/context";
import { dateFromKey, localDateKey, workspaceDateKey } from "../items/dates";
import { useItemPanelRoute } from "../items/routing";
import { Card, Feedback, field, useOperation, type Team } from "./ui";

export function WorkspaceCalendar(props: {
  workspaceId: Id<"workspaces">;
  team: Team;
  assignments: Doc<"taskAssignments">[];
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const operations = useOperation();
  const schedule = createMutation(api.collaboration.scheduleEvent);
  const [date, setDate] = createSignal(
    untrack(() => workspaceDateKey(Date.now(), props.team.timezone)),
  );
  const [view, setView] = createSignal<"day" | "week" | "month">("week");
  const [member, setMember] = createSignal("");
  const [selected, setSelected] = createSignal<Id<"items">>();
  const selectedItem = () => items.itemById(selected());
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
  const matches = (item: ItemView) =>
    !member() ||
    (member() === "shared"
      ? !entries(item).length
      : entries(item).some((row) => row.profileId === member()));
  const days = () => {
    const anchor = dateFromKey(date());
    if (view() === "day") return [date()];
    if (view() === "month") anchor.setDate(1);
    anchor.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7));
    return Array.from({ length: view() === "month" ? 42 : 7 }, (_, offset) => {
      const day = new Date(anchor);
      day.setDate(day.getDate() + offset);
      return localDateKey(day);
    });
  };
  const navigate = (delta: number) => {
    const day = dateFromKey(date());
    if (view() === "month") day.setMonth(day.getMonth() + delta, 1);
    else day.setDate(day.getDate() + delta * (view() === "week" ? 7 : 1));
    setDate(localDateKey(day));
  };
  const localInput = (stamp?: number) => {
    if (stamp === undefined) return "";
    const value = new Date(stamp);
    return (
      localDateKey(value) +
      "T" +
      String(value.getHours()).padStart(2, "0") +
      ":" +
      String(value.getMinutes()).padStart(2, "0")
    );
  };
  const clock = (stamp: number) =>
    new Intl.DateTimeFormat(undefined, {
      timeZone: props.team.timezone,
      hour: "numeric",
      minute: "2-digit",
    }).format(stamp);

  return (
    <Card title="Shared calendar">
      <div class="collab-actions">
        <button
          type="button"
          aria-label="Previous period"
          onClick={() => navigate(-1)}
        >
          ‹
        </button>
        <input
          type="date"
          aria-label="Calendar date"
          value={date()}
          onChange={(event) =>
            event.currentTarget.value && setDate(event.currentTarget.value)
          }
        />
        <button
          type="button"
          aria-label="Next period"
          onClick={() => navigate(1)}
        >
          ›
        </button>
        <For each={["day", "week", "month"] as const}>
          {(entry) => (
            <button
              type="button"
              aria-pressed={view() === entry ? "true" : "false"}
              onClick={() => setView(entry)}
            >
              {entry}
            </button>
          )}
        </For>
        <select
          aria-label="Filter calendar by member"
          value={member()}
          onChange={(event) => setMember(event.currentTarget.value)}
        >
          <option value="">All members</option>
          <option value="shared">Shared entries</option>
          <For each={props.team.members} keyed={(row) => row.profileId}>
            {(row) => <option value={row().profileId}>{row().name}</option>}
          </For>
        </select>
        <button
          type="button"
          class="primary-action"
          onClick={() => panel.createItem({ date: date() })}
        >
          Add dated Item
        </button>
      </div>
      <p class="collab-muted">Times shown in {props.team.timezone}.</p>
      <div class="collab-calendar" data-view={view()}>
        <For each={days()}>
          {(day) => (
            <div class="collab-day">
              <strong>
                {dateFromKey(day).toLocaleDateString(undefined, {
                  weekday: view() === "month" ? undefined : "short",
                  month: "short",
                  day: "numeric",
                })}
              </strong>
              <For
                each={items.activeItems.filter(
                  (item) =>
                    item.workspaceId === props.workspaceId &&
                    item.dueDate === day &&
                    matches(item),
                )}
                keyed={(item) => item._id}
              >
                {(item) => (
                  <button
                    type="button"
                    aria-pressed={selected() === item()._id ? "true" : "false"}
                    onClick={() => setSelected(item()._id)}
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
                    {item().startsAt ? clock(item().startsAt!) + " " : ""}
                    {item().title}
                  </button>
                )}
              </For>
            </div>
          )}
        </For>
      </div>
      <Feedback operations={operations} />
      <Show when={selectedItem()?._id} keyed>
        {(itemId) => (
          <section>
            <div class="collab-actions">
              <strong>{selectedItem()?.title}</strong>
              <button type="button" onClick={() => panel.openItem(itemId)}>
                Open details
              </button>
            </div>
            <form
              class="collab-form"
              onSubmit={operations.submit((data) => {
                const start = field(data, "start"),
                  end = field(data, "end");
                return schedule({
                  itemId,
                  date: field(data, "date"),
                  startsAt: start ? new Date(start).getTime() : undefined,
                  endsAt: end ? new Date(end).getTime() : undefined,
                  eventMemberId:
                    (field(data, "member") as Id<"profiles">) || undefined,
                });
              }, false)}
            >
              <label>
                Workspace date
                <input
                  type="date"
                  name="date"
                  defaultValue={selectedItem()?.dueDate ?? date()}
                  required
                />
              </label>
              <label>
                Start (your time zone)
                <input
                  type="datetime-local"
                  name="start"
                  defaultValue={localInput(selectedItem()?.startsAt)}
                />
              </label>
              <label>
                End (your time zone)
                <input
                  type="datetime-local"
                  name="end"
                  defaultValue={localInput(selectedItem()?.endsAt)}
                />
              </label>
              <Show when={selectedItem()?.type === "Event"}>
                <label>
                  Calendar member
                  <select
                    name="member"
                    value={selectedItem()?.eventMemberId ?? ""}
                  >
                    <option value="">Shared Event</option>
                    <For
                      each={props.team.members}
                      keyed={(row) => row.profileId}
                    >
                      {(row) => (
                        <option value={row().profileId}>{row().name}</option>
                      )}
                    </For>
                  </select>
                </label>
              </Show>
              <button disabled={operations.pending()}>
                Save date and time
              </button>
            </form>
          </section>
        )}
      </Show>
    </Card>
  );
}
