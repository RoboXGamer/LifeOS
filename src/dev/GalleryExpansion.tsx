import { createSignal, For, Show } from "solid-js";
import { Button, IconButton, Notice, Skeleton } from "../components/ui";
import { ActionMenu } from "../components/ui/ActionMenu";
import { Icon } from "../Icon";
import { Comparison } from "./GalleryFeatureStates";

function StateMatrix() {
  const [count, setCount] = createSignal(0);
  const [selected, setSelected] = createSignal(false);
  const states = [
    "default",
    "hover",
    "focus",
    "pressed",
    "disabled",
    "pending",
  ];
  return (
    <section id="states" class="gallery-section">
      <h2>Interaction state comparison</h2>
      <p class="gallery-note">
        Production controls. Pinned examples are inert. Use Tab, Space or Enter
        in Try it.
      </p>
      <div class="gallery-state-grid">
        <For each={["primary", "secondary", "quiet", "danger"] as const}>
          {(variant) => (
            <Comparison
              title={variant}
              states={states}
              render={(state) => (
                <Button
                  variant={variant}
                  pending={state === "pending"}
                  disabled={state === "disabled"}
                >
                  Action
                </Button>
              )}
            />
          )}
        </For>
        <Comparison
          title="Icon action"
          states={states}
          render={(state) => (
            <IconButton
              label="Edit"
              pending={state === "pending"}
              disabled={state === "disabled"}
            >
              <Icon name="edit" size={18} />
            </IconButton>
          )}
        />
        <Comparison
          title="Input"
          wide
          states={[
            "empty",
            "focus",
            "filled",
            "filled + focus",
            "invalid",
            "invalid + focus",
            "read-only",
            "disabled",
          ]}
          render={(state) => (
            <input
              class="ui-input"
              aria-label="Title"
              placeholder="Add a title"
              value={
                state.startsWith("filled") || state === "read-only"
                  ? "Plan project"
                  : ""
              }
              aria-invalid={state.startsWith("invalid") ? "true" : undefined}
              disabled={state === "disabled"}
              readonly={state === "read-only"}
            />
          )}
        />
        <Comparison
          title="Select"
          states={["default", "focus", "disabled"]}
          render={(state) => (
            <select
              class="ui-input"
              aria-label="Area"
              disabled={state === "disabled"}
            >
              <option>Work</option>
              <option>Personal</option>
            </select>
          )}
        />
        <Comparison
          title="Toggle"
          states={["default", "hover", "focus", "selected", "selected + focus"]}
          render={(state) => (
            <Button
              aria-pressed={state.startsWith("selected") ? "true" : "false"}
            >
              Hide done
            </Button>
          )}
        />
        <div class="gallery-state-family">
          <h3>Try it</h3>
          <div class="gallery-row">
            <Button variant="primary" onClick={() => setCount(count() + 1)}>
              Action
            </Button>
            <Button
              aria-pressed={selected() ? "true" : "false"}
              onClick={() => setSelected(!selected())}
            >
              Hide done
            </Button>
            <Button
              variant="quiet"
              onClick={() => {
                setCount(0);
                setSelected(false);
              }}
            >
              Reset
            </Button>
            <span role="status">
              {count()} actions · Completed items{" "}
              {selected() ? "hidden" : "visible"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Menus() {
  const [message, setMessage] = createSignal("");
  return (
    <div class="gallery-sample">
      <div class="gallery-label">Production menu · local actions</div>
      <div class="gallery-row">
        <ActionMenu
          label="Item actions"
          triggerText="Item actions"
          actions={[
            {
              label: "Edit",
              icon: "edit",
              onSelect: () => setMessage("Edit selected locally"),
            },
            {
              label: "Archive",
              icon: "archive",
              onSelect: () => setMessage("Archived locally"),
            },
            {
              label: "Delete",
              disabled: true,
              reason: "Owner only",
              onSelect: () => {},
            },
          ]}
        />
        <p role="status">{message()}</p>
      </div>
    </div>
  );
}

function DragFixture() {
  const [items, setItems] = createSignal([
    "Plan project",
    "Research",
    "Write draft",
  ]);
  const [drag, setDrag] = createSignal("");
  const [target, setTarget] = createSignal("");
  function move(item: string, delta: number) {
    const next = [...items()];
    const i = next.indexOf(item);
    const j = i + delta;
    if (j >= 0 && j < next.length) {
      [next[i], next[j]] = [next[j], next[i]];
      setItems(next);
    }
  }
  return (
    <div class="gallery-grid">
      <div class="gallery-sample">
        <div class="gallery-label">
          Local drag and drop - reorder by dragging
        </div>
        <p class="gallery-note">
          Use the buttons to reorder with keyboard. Changes stay in this page.
        </p>
        <div class="gallery-drag-list">
          <For each={items()}>
            {(item, index) => (
              <div
                class={
                  "gallery-drag-item " +
                  (drag() === item ? "is-dragging " : "") +
                  (target() === item ? "is-target" : "")
                }
                draggable="true"
                onDragStart={(e) => {
                  setDrag(item);
                  e.dataTransfer?.setData("text/plain", item);
                }}
                onDragEnd={() => {
                  setDrag("");
                  setTarget("");
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setTarget(item);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const source = drag();
                  if (source && source !== item) {
                    const next = items().filter((x) => x !== source);
                    next.splice(next.indexOf(item), 0, source);
                    setItems(next);
                  }
                  setDrag("");
                  setTarget("");
                }}
              >
                <span>:: {item}</span>
                <button
                  type="button"
                  disabled={index() === 0}
                  aria-label={"Move " + item + " up"}
                  onClick={() => move(item, -1)}
                >
                  Up
                </button>
                <button
                  type="button"
                  disabled={index() === items().length - 1}
                  aria-label={"Move " + item + " down"}
                  onClick={() => move(item, 1)}
                >
                  Down
                </button>
              </div>
            )}
          </For>
        </div>
      </div>
      <div class="gallery-sample">
        <div class="gallery-label">Drag states - illustrations</div>
        <div class="gallery-drag-list">
          <div class="gallery-drag-item is-dragging">:: Dragging</div>
          <div class="gallery-drag-item is-target">
            Valid target - insert before
          </div>
          <div class="gallery-drag-item is-after">
            Valid target - insert after
          </div>
          <div class="gallery-drag-item is-invalid">Invalid target</div>
        </div>
      </div>
    </div>
  );
}

function CalendarExamples() {
  const [day, setDay] = createSignal(27);
  const [view, setView] = createSignal("week");
  return (
    <div class="gallery-grid">
      <div class="gallery-sample">
        <div class="gallery-label">Calendar views - local selection</div>
        <div class="area-calendar-page">
          <div class="calendar-toolbar">
            <div class="calendar-navigation">
              <button
                type="button"
                onClick={() => setDay(Math.max(1, day() - 1))}
                aria-label="Previous day"
              >
                &lt;
              </button>
              <strong>December {day()}, 2026</strong>
              <button
                type="button"
                onClick={() => setDay(Math.min(31, day() + 1))}
                aria-label="Next day"
              >
                &gt;
              </button>
            </div>
            <div class="calendar-view-tabs">
              <For each={["week", "agenda", "month"]}>
                {(x) => (
                  <button
                    type="button"
                    class={view() === x ? "active" : ""}
                    aria-pressed={view() === x ? "true" : "false"}
                    onClick={() => setView(x)}
                  >
                    {x}
                  </button>
                )}
              </For>
            </div>
          </div>
          <Show when={view() === "week"}>
            <div class="week-calendar">
              <For each={[25, 26, 27, 28, 29, 30, 31]}>
                {(n) => (
                  <section
                    class={day() === n ? "selected" : ""}
                    onClick={() => setDay(n)}
                  >
                    <header>
                      <span>Dec</span>
                      <strong>{n}</strong>
                    </header>
                    <div>
                      <Show when={n === 27}>
                        <button class="calendar-chip type-task" type="button">
                          Project update
                        </button>
                      </Show>
                    </div>
                  </section>
                )}
              </For>
            </div>
          </Show>
          <Show when={view() === "month"}>
            <div class="month-product-calendar">
              <For each={["M", "T", "W", "T", "F", "S", "S"]}>
                {(x) => <span>{x}</span>}
              </For>
              <For each={Array.from({ length: 31 }, (_, i) => i + 1)}>
                {(n) => (
                  <button
                    type="button"
                    class={day() === n ? "selected" : ""}
                    onClick={() => setDay(n)}
                  >
                    <strong>{n}</strong>
                    <Show when={n === 27}>
                      <small>Project update</small>
                    </Show>
                  </button>
                )}
              </For>
            </div>
          </Show>
          <Show when={view() === "agenda"}>
            <div class="calendar-agenda">
              <section>
                <header>
                  <strong>Dec 27</strong>
                  <span>1</span>
                </header>
                <p>Project update - Task</p>
              </section>
            </div>
          </Show>
        </div>
      </div>
      <div class="gallery-sample">
        <div class="gallery-label">Empty / loading / error / saving</div>
        <p class="calendar-empty-copy">No dated Items in this range.</p>
        <Skeleton variant="row" count={2} />
        <Notice tone="error">Couldn't load Items.</Notice>
        <Button pending>Save</Button>
      </div>
    </div>
  );
}

export default function GalleryExpansion() {
  return (
    <>
      <StateMatrix />
      <section id="menus-drag" class="gallery-section">
        <h2>Menus and drag/drop</h2>
        <Menus />
        <DragFixture />
      </section>
      <section id="full-calendar" class="gallery-section">
        <h2>Full calendar examples</h2>
        <CalendarExamples />
      </section>
    </>
  );
}
