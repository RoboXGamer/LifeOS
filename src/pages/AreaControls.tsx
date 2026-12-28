import * as Popover from "@kobalte/core/popover";
import {
  createMemo,
  createSignal,
  For,
  Show,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { Button, Field, IconButton } from "../components/ui";
import { Icon } from "../Icon";
import { boardOtherItems, boardTasks } from "../features/items/board";
import { priorityLabel } from "../features/items/types";
import type { ItemView } from "../features/items/context";

const sessionPreferences = new Map<string, string>();

export function preference(
  area: Accessor<string>,
  key: string,
  options: string[] | (() => string[]),
) {
  const choices = () => (typeof options === "function" ? options() : options);
  const storageKey = () => "lifeos.area." + area() + "." + key;
  const [value, set] = createSignal<string>(() => {
    const id = storageKey();
    let saved: string | undefined | null;
    try {
      saved = localStorage.getItem(id);
    } catch {
      saved = sessionPreferences.get(id);
    }
    if (saved && choices().includes(saved)) return saved;
    return choices()[0];
  });
  return [
    value,
    (next: string) => {
      if (!choices().includes(next)) return;
      set(next);
      try {
        localStorage.setItem(storageKey(), next);
      } catch {
        sessionPreferences.set(storageKey(), next);
      }
    },
  ] as const;
}

export function AreaPopover(
  props: ParentProps<{
    label: "Filter" | "View options";
    count?: number;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
  }>,
) {
  return (
    <Popover.Root
      open={props.open}
      onOpenChange={props.onOpenChange}
      placement="bottom-end"
      gutter={6}
    >
      <Popover.Trigger class="ui-btn ui-btn--secondary">
        <Icon
          name={props.label === "Filter" ? "filter" : "settings"}
          size={16}
        />
        {props.label}
        <Show when={props.count}>
          <span class="area-filter-count">{props.count}</span>
        </Show>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content class="area-popover">
          <header>
            <Popover.Title>{props.label}</Popover.Title>
            <Popover.CloseButton
              aria-label={"Close " + props.label}
              class="ui-icon-btn"
            >
              <Icon name="close" size={16} />
            </Popover.CloseButton>
          </header>
          {props.children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const types = ["All", "Task", "Note", "Event", "Expense", "Income"];
const completed: Record<string, string> = {
  "": "All done",
  "7": "Done · 7 days",
  "30": "Done · 30 days",
  hidden: "Hide done",
};

export function createAreaFilters(
  area: Accessor<string>,
  rows: Accessor<ItemView[]>,
  query: Accessor<string>,
) {
  const tags = createMemo(() =>
    [...new Set(rows().flatMap((row) => row.tags))].sort(),
  );
  const [type, setType] = preference(area, "type", types);
  const [days, setDays] = preference(area, "done", ["", "7", "30", "hidden"]);
  const [priority, setPriority] = preference(area, "priority", [
    "",
    "1",
    "2",
    "3",
    "0",
  ]);
  const [savedTag, setTag] = preference(area, "tag", () => ["", ...tags()]);
  const tag = () => (tags().includes(savedTag()) ? savedTag() : "");
  const active = createMemo(() =>
    [
      { label: type() === "All" ? "" : type(), clear: () => setType("All") },
      {
        label:
          priority() === "0"
            ? "No priority"
            : priority()
              ? priorityLabel(Number(priority()) as 1 | 2 | 3) + " priority"
              : "",
        clear: () => setPriority(""),
      },
      { label: tag() ? "#" + tag() : "", clear: () => setTag("") },
      { label: days() ? completed[days()] : "", clear: () => setDays("") },
    ].filter((filter) => filter.label),
  );
  const reset = () => active().forEach((filter) => filter.clear());
  const matches = createMemo(() => {
    const scoped = rows().filter(
      (item) => type() === "All" || item.type === type(),
    );
    return [
      ...boardTasks(scoped, query(), priority(), tag(), days(), Date.now()),
      ...boardOtherItems(scoped, query(), priority(), tag()),
    ];
  });
  return {
    type,
    setType,
    days,
    setDays,
    priority,
    setPriority,
    tag,
    setTag,
    tags,
    active,
    reset,
    matches,
  };
}

type Filters = ReturnType<typeof createAreaFilters>;

export function AreaToolbar(
  props: ParentProps<{
    filters: Filters;
    query: string;
    onQuery: (query: string) => void;
  }>,
) {
  const filters = props.filters;
  let search!: HTMLInputElement;
  return (
    <>
      <div class="area-toolbar">
        <div class="area-search">
          <Icon name="search" size={17} />
          <input
            ref={(el) => {
              search = el;
            }}
            aria-label="Search this Area"
            value={props.query}
            placeholder="Search this Area…"
            onInput={(e) => props.onQuery(e.currentTarget.value)}
          />
          <Show when={props.query}>
            <IconButton
              label="Clear search"
              size="compact"
              onClick={() => {
                props.onQuery("");
                search.focus();
              }}
            >
              <Icon name="close" size={16} />
            </IconButton>
          </Show>
        </div>
        <AreaPopover label="Filter" count={filters.active().length}>
          <Field label="Item type">
            <select
              class="ui-input"
              value={filters.type()}
              onChange={(e) => filters.setType(e.currentTarget.value)}
            >
              <For each={types}>{(name) => <option>{name}</option>}</For>
            </select>
          </Field>
          <Field label="Priority">
            <select
              class="ui-input"
              value={filters.priority()}
              onChange={(e) => filters.setPriority(e.currentTarget.value)}
            >
              <option value="">All priorities</option>
              <For each={[1, 2, 3] as const}>
                {(p) => <option value={p}>{priorityLabel(p)}</option>}
              </For>
              <option value="0">No priority</option>
            </select>
          </Field>
          <Field label="Tag">
            <select
              class="ui-input"
              value={filters.tag()}
              onChange={(e) => filters.setTag(e.currentTarget.value)}
            >
              <option value="">All tags</option>
              <For each={filters.tags()}>
                {(t) => <option value={t}>#{t}</option>}
              </For>
            </select>
          </Field>
          <Field label="Completed tasks">
            <select
              class="ui-input"
              value={filters.days()}
              onChange={(e) => filters.setDays(e.currentTarget.value)}
            >
              <option value="">{completed[""]}</option>
              <option value="7">{completed["7"]}</option>
              <option value="30">{completed["30"]}</option>
              <option value="hidden">{completed.hidden}</option>
            </select>
          </Field>
          <Button disabled={!filters.active().length} onClick={filters.reset}>
            Reset filters
          </Button>
        </AreaPopover>
        {props.children}
      </div>
      <Show when={filters.active().length}>
        <div class="area-filter-chips" aria-label="Active filters" role="group">
          <For each={filters.active()}>
            {(filter) => (
              <Button
                size="compact"
                aria-label={"Remove " + filter.label}
                onClick={filter.clear}
              >
                {filter.label}
                <Icon name="close" size={14} />
              </Button>
            )}
          </For>
          <Button size="compact" variant="quiet" onClick={filters.reset}>
            Clear filters
          </Button>
        </div>
      </Show>
    </>
  );
}
