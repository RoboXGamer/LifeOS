import { createSignal, Show, For, type ParentProps } from "solid-js";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  IconButton,
  Modal,
  Notice,
  Skeleton,
} from "../components/ui";
import { Icon, type IconName } from "../Icon";
import { AreaEditor } from "../pages/Areas";
import "../App.css";
import { AreaCard, AreaViewToggle, type AreaView } from "../features/AreaCard";
import { ItemRowContent } from "../features/items/ItemRow";
import type { Id } from "../../convex/_generated/dataModel";
import "../pages/AreaBoard.css";
import "../pages/AreaCalendar.css";
import "../pages/Agenda.css";
import "../pages/Organization.css";
import { InboxCapture } from "../features/items/InboxCapture";
import "../features/items/ItemRow.css";
import "../features/items/ItemInspector.css";
import "../features/workspaces/WorkspaceMenu.css";
import "./gallery.css";
import GalleryExpansion from "./GalleryExpansion";
import GalleryFlows from "./GalleryFlows";
import GalleryFeatureStates from "./GalleryFeatureStates";

function Sample(props: ParentProps<{ title: string; note?: string }>) {
  return (
    <div class="gallery-sample">
      <div class="gallery-label">{props.title}</div>
      {props.children}
      {props.note && <small class="gallery-note">{props.note}</small>}
    </div>
  );
}

function InboxItem(props: {
  title: string;
  detail: string;
  disabled?: boolean;
}) {
  return (
    <button class="inbox-item" disabled={props.disabled}>
      <span>
        <Icon name="inbox" size={17} />
      </span>
      <div>
        <strong>{props.title}</strong>
        <small>{props.detail}</small>
      </div>
      <Icon name="chevronRight" size={16} />
    </button>
  );
}

function ItemRowFixture(props: {
  title: string;
  done?: boolean;
  priority?: 1 | 2 | 3;
}) {
  const [done, setDone] = createSignal(!!props.done);
  return (
    <ItemRowContent
      item={{
        _id: props.title as Id<"items">,
        title: props.title,
        type: "Task",
        parentId: null,
        priority: props.priority,
        tags: ["focus"],
        status: done() ? "Done" : "In Progress",
        dueDate: "2026-12-27",
      }}
      areaName="Work"
      onOpen={() => document.getElementById("live-inspector")?.scrollIntoView()}
      onToggleTask={(_, value) => setDone(value)}
    />
  );
}

export default function ComponentGallery() {
  const [notice, setNotice] = createSignal(true);
  const [invalid, setInvalid] = createSignal(true);
  const [dialog, setDialog] = createSignal(false);
  const [editor, setEditor] = createSignal(false);
  const [capture, setCapture] = createSignal("");
  const [tab, setTab] = createSignal<AreaView>("grid");
  const [filter, setFilter] = createSignal("");
  const [width, setWidth] = createSignal("100%");
  const [selectedTag, setSelectedTag] = createSignal("focus");
  return (
    <main
      id="gallery-top"
      class="gallery"
      style={{ "--preview-width": width() }}
    >
      <header class="gallery-header">
        <p>DEVELOPMENT ONLY · LOCAL FIXTURES</p>
        <h1>Component inspection</h1>
        <p>
          Dialogs, validation, notice dismissal, capture and selection use local
          state. Other actions are visual samples only. No workspace data is
          saved.
        </p>
        <nav aria-label="Gallery index">
          <For
            each={[
              ["primitives", "Foundations · Buttons and fields"],
              ["states", "Controls · State comparison"],
              ["feature-states", "Patterns · Feature states"],
              ["menus-drag", "Patterns · Menus and drag"],
              ["shell", "Screens · Shell and Inbox"],
              ["areas", "Screens · Areas"],
              ["items", "Screens · Items"],
              ["board", "Screens · Board"],
              ["calendar", "Screens · Agenda and calendar"],
              ["tags", "Screens · Tags"],
              ["live-inspector", "Flows · Item inspector"],
              ["local-board", "Flows · Interactive board"],
              ["full-calendar", "Flows · Calendar views"],
            ].filter(([, title]) =>
              title.toLowerCase().includes(filter().trim().toLowerCase()),
            )}
          >
            {([id, title]) => <a href={"#" + id}>{title}</a>}
          </For>
        </nav>
      </header>
      <div class="gallery-toolbar">
        <a href="#gallery-top">Index</a>
        <input
          type="search"
          aria-label="Search gallery index"
          class="ui-input"
          placeholder="Find section"
          onInput={(event) => {
            setFilter(event.currentTarget.value);
            window.scrollTo({ top: 0, behavior: "instant" });
          }}
        />
        <select
          class="ui-input"
          aria-label="Maximum section width"
          onChange={(event) => setWidth(event.currentTarget.value)}
        >
          <option value="100%">Full width</option>
          <option value="768px">768 px</option>
          <option value="390px">390 px</option>
          <option value="320px">320 px</option>
        </select>
      </div>
      <section id="primitives" class="gallery-section">
        <h2>Shared primitives</h2>
        <div class="gallery-grid">
          <Sample title="Production · Buttons">
            <div class="gallery-stack" inert>
              <For each={["primary", "secondary", "quiet", "danger"] as const}>
                {(variant) => (
                  <div class="gallery-row">
                    <Button variant={variant}>{variant}</Button>
                    <Button variant={variant} disabled>
                      Disabled
                    </Button>
                    <Button variant={variant} pending>
                      Saving
                    </Button>
                  </div>
                )}
              </For>
              <IconButton label="Edit">
                <Icon name="edit" size={18} />
              </IconButton>
            </div>
          </Sample>
          <Sample title="Fields · empty, filled, disabled and validation">
            <div class="gallery-stack">
              <Field
                label="Title"
                hint="Required"
                error={invalid() ? "A title is required." : undefined}
              >
                <input
                  class="ui-input"
                  placeholder="Add a title"
                  onInput={(e) => setInvalid(!e.currentTarget.value.trim())}
                  required
                />
              </Field>
              <Field label="Description">
                <textarea class="ui-input ui-textarea" rows="2">
                  A filled field
                </textarea>
              </Field>
              <Field label="Area">
                <select class="ui-input" disabled>
                  <option>Unavailable</option>
                </select>
              </Field>
            </div>
          </Sample>
          <Sample title="Badges and notices">
            <div class="gallery-stack">
              <div class="gallery-row">
                <For
                  each={
                    [
                      "neutral",
                      "brand",
                      "success",
                      "warning",
                      "danger",
                    ] as const
                  }
                >
                  {(tone) => <Badge tone={tone}>{tone}</Badge>}
                </For>
              </div>
              <Notice tone="warning">
                Reconnecting. Your list is still available.
              </Notice>
              <Show
                when={notice()}
                fallback={
                  <Button onClick={() => setNotice(true)}>Show error</Button>
                }
              >
                <Notice tone="error" onDismiss={() => setNotice(false)}>
                  Could not save changes.
                </Notice>
              </Show>
            </div>
          </Sample>
          <Sample title="Loading and empty">
            <Skeleton variant="row" count={2} />
            <EmptyState
              icon="inbox"
              title="Nothing here yet"
              text="Capture something to get started."
            />
          </Sample>
          <Sample title="Dialogs · real shared components">
            <div class="gallery-row">
              <Button onClick={() => setDialog(true)}>Open dialog</Button>
              <Button onClick={() => setEditor(true)}>Edit Area</Button>
            </div>
            <Modal
              open={dialog()}
              onOpenChange={setDialog}
              title="Archive item?"
              description="You can restore it later."
              showCloseButton
            >
              <div class="gallery-row">
                <Button onClick={() => setDialog(false)}>Cancel</Button>
                <Button variant="danger" onClick={() => setDialog(false)}>
                  Archive
                </Button>
              </div>
            </Modal>
            <AreaEditor
              area={null}
              open={editor()}
              onClose={() => setEditor(false)}
              onSave={() => setEditor(false)}
            />
          </Sample>
        </div>
      </section>
      <section id="shell" class="gallery-section">
        <h2>Shell & inbox · local capture and illustrations</h2>
        <div class="gallery-grid">
          <Sample title="Navigation · selected and idle">
            <div class="gallery-nav sidebar" inert>
              <nav class="nav-items">
                <For
                  each={
                    [
                      ["inbox", false],
                      ["grid", true],
                      ["calendar", false],
                      ["tag", false],
                    ] as [IconName, boolean][]
                  }
                >
                  {([icon, active]) => (
                    <button
                      class={`nav-button ${active ? "active" : ""}`}
                      aria-label={icon}
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon name={icon} size={22} />
                    </button>
                  )}
                </For>
              </nav>
            </div>
          </Sample>
          <Sample title="Inbox · capture, filled and disabled">
            <div class="gallery-inbox inbox-panel">
              <header>
                <div class="inbox-title-row">
                  <h2>Inbox</h2>
                  <strong class="inbox-count">3</strong>
                </div>
              </header>
              <div class="inbox-capture-row">
                <InboxCapture
                  value={capture()}
                  onInput={setCapture}
                  onCapture={() => setCapture("")}
                />
              </div>
              <div class="inbox-list" inert>
                <InboxItem
                  title="Plan next week"
                  detail="Unsorted · choose a type when ready"
                />
                <InboxItem
                  title="A longer captured thought that may wrap across multiple lines"
                  detail="Task · ready to organize"
                />
                <InboxItem
                  title="Saving…"
                  detail="Unsorted · choose a type when ready"
                  disabled
                />
              </div>
            </div>
          </Sample>
          <Sample title="Connection / error">
            <Notice tone="warning">
              Reconnecting. Your list is still available.
            </Notice>
            <Notice tone="error">Couldn’t open this workspace.</Notice>
          </Sample>
          <Sample title="Workspace menu · selected, account and disabled actions">
            <section class="workspace-popover gallery-workspace" inert>
              <header>
                <div>
                  <span>Workspace</span>
                  <strong>Personal</strong>
                </div>
              </header>
              <div class="workspace-list">
                <button class="selected">
                  <strong>Personal</strong>
                  <small>Owner</small>
                </button>
                <button>
                  <strong>Team workspace with a long name</strong>
                  <small>Member</small>
                </button>
              </div>
              <form class="workspace-form" onSubmit={(e) => e.preventDefault()}>
                <input
                  aria-label="Workspace name"
                  placeholder="Workspace name"
                />
                <button>Create</button>
              </form>
              <footer>
                <button>
                  <Icon name="user" size={16} /> Log in
                </button>
                <button>
                  <Icon name="plus" size={16} /> New
                </button>
                <button disabled>
                  <Icon name="archive" size={16} /> Archive
                </button>
              </footer>
            </section>
          </Sample>
        </div>
      </section>
      <section id="areas" class="gallery-section">
        <h2>Areas</h2>
        <div class="gallery-row">
          <AreaViewToggle view={tab()} onChange={setTab} />
          <span class="gallery-note">
            Production cards · local data · navigation disabled
          </span>
        </div>
        <div class="gallery-sample">
          <div class={["areas-grid", "view-" + tab()]} inert>
            <AreaCard
              href="#areas"
              name="Work"
              icon="briefcase"
              color="#5a45e5"
            />
            <AreaCard
              href="#areas"
              name="Personal projects with a very long Area name"
              icon="heart"
              color="#e0526d"
              target
            />
            <AreaCard
              href="#areas"
              name="Moving…"
              icon="folder"
              color="#13a06a"
              moving
            />
          </div>
        </div>
      </section>
      <section id="items" class="gallery-section">
        <h2>Items & inspector fields · local data</h2>
        <div class="gallery-grid gallery-grid--wide">
          <Sample title="Item rows · active, completed, overflow">
            <ItemRowFixture title="Prepare project update" priority={1} />
            <ItemRowFixture
              title="Completed task with a particularly long title to test overflow in a narrow space"
              done
            />
          </Sample>
          <Sample title="Inspector · common fields">
            <div class="item-form-grid">
              <Field label="Type">
                <select class="ui-input">
                  <option>Task</option>
                  <option>Note</option>
                  <option>Event</option>
                  <option>Expense</option>
                  <option>Income</option>
                </select>
              </Field>
              <Field label="Area">
                <select class="ui-input">
                  <option>Work</option>
                </select>
              </Field>
              <Field label="Status">
                <select class="ui-input">
                  <option>Todo</option>
                  <option>In Progress</option>
                  <option>Done</option>
                </select>
              </Field>
              <Field label="Priority">
                <select class="ui-input">
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </Field>
              <Field label="Due date">
                <input class="ui-input" type="date" value="2026-12-27" />
              </Field>
              <Field label="Parent">
                <select class="ui-input" disabled>
                  <option>None</option>
                </select>
              </Field>
            </div>
          </Sample>
        </div>
      </section>
      <section id="board" class="gallery-section">
        <h2>Board · illustration</h2>
        <Sample title="Lanes, child relationship, empty lane and drop target approximation">
          <div
            class="personal-board"
            inert
            data-layout="Board"
            data-density="Comfortable"
          >
            <div class="board-options">
              <select aria-label="Layout">
                <option>Board</option>
                <option>Grouped list</option>
              </select>
              <select aria-label="Density">
                <option>Comfortable</option>
                <option>Compact</option>
              </select>
            </div>
            <div class="personal-lanes">
              <For each={["Todo", "In Progress", "Done"]}>
                {(status, index) => (
                  <section>
                    <h3>
                      <i data-status={status} />
                      {status}
                    </h3>
                    {index() < 2 && (
                      <article>
                        <button type="button">
                          <strong>
                            {index() ? "Writing a draft" : "Plan the project"}
                          </strong>
                        </button>
                        <div class="board-family">
                          <details open>
                            <summary>1 child Item</summary>
                            <button>Research · Task · Todo</button>
                          </details>
                        </div>
                      </article>
                    )}
                  </section>
                )}
              </For>
            </div>
            <div class="board-other-items">
              <h3>
                Other Items <span>1</span>
              </h3>
              <div class="board-other-grid">
                <article>
                  <button>
                    <span class="board-other-type">
                      <Icon name="description" size={14} /> Note
                    </span>
                    <strong>Project notes</strong>
                    <small>#work</small>
                  </button>
                </article>
              </div>
            </div>
          </div>
        </Sample>
      </section>
      <section id="calendar" class="gallery-section">
        <h2>Agenda & calendar · illustrations</h2>
        <div class="gallery-grid">
          <Sample title="Agenda · selected day, filters, cards and empty">
            <div class="agenda" inert>
              <header>
                <h2>Agenda</h2>
                <Button>Filters</Button>
                <Button variant="primary">New Item</Button>
              </header>
              <div class="ag-filters">
                <button aria-pressed="true">All</button>
                <button aria-pressed="false">Task</button>
                <label>
                  <input type="checkbox" /> Hide completed
                </label>
              </div>
              <nav>
                <button aria-pressed="true">Sun 27</button>
                <button aria-pressed="false">Mon 28</button>
              </nav>
              <div class="ag-scroll">
                <h3>Today</h3>
                <article class="ag-card" data-type="Task">
                  <input type="checkbox" aria-label="Complete task" />
                  <button class="ag-open">
                    <span class="ag-copy">
                      <strong>Prepare project update</strong>
                      <span class="ag-tags">
                        <Badge tone="brand">#focus</Badge>
                      </span>
                    </span>
                  </button>
                </article>
                <h3>Tomorrow</h3>
                <div class="ag-empty">
                  <p>Nothing scheduled for this day.</p>
                  <Button>Add item</Button>
                </div>
              </div>
            </div>
          </Sample>
          <Sample title="Calendar toolbar · selected view">
            <div class="area-calendar-page" inert>
              <div class="calendar-toolbar">
                <div class="calendar-navigation">
                  <button aria-label="Previous">‹</button>
                  <strong>December 2026</strong>
                  <button aria-label="Next">›</button>
                  <button>Today</button>
                </div>
                <div class="calendar-view-tabs">
                  <button class="active" aria-pressed="true">
                    week
                  </button>
                  <button>agenda</button>
                  <button>month</button>
                </div>
              </div>
            </div>
          </Sample>
        </div>
      </section>
      <section id="tags" class="gallery-section">
        <h2>Tags</h2>
        <Sample title="Selected, idle, inline creation and add button">
          <div class="organization-page">
            <div class="tag-list">
              <For each={["focus", "work", "a very long tag name"]}>
                {(tag) => (
                  <article
                    class={`tag-pill ${selectedTag() === tag ? "selected" : ""}`}
                  >
                    <button
                      class="tag-pill__main"
                      aria-pressed={selectedTag() === tag ? "true" : "false"}
                      onClick={() => setSelectedTag(tag)}
                    >
                      <span class="tag-pill__hash">#</span>
                      <span class="tag-pill__name">{tag}</span>
                      <span class="tag-pill__count">3</span>
                    </button>
                    <button
                      class="tag-pill__overflow"
                      aria-label={`Actions for ${tag}`}
                    >
                      <Icon name="more" size={15} />
                    </button>
                  </article>
                )}
              </For>
              <form
                class="tag-pill tag-inline-create"
                onSubmit={(e) => e.preventDefault()}
              >
                <span class="tag-pill__hash">#</span>
                <input aria-label="New tag name" placeholder="New tag" />
              </form>
              <button class="tag-add-pill">
                <Icon name="plus" size={14} /> New tag
              </button>
            </div>
          </div>
        </Sample>
      </section>
      <GalleryExpansion />
      <GalleryFeatureStates />
      <GalleryFlows />
      <footer class="gallery-footer">
        Fixtures only. Actual workspace menus, live subscriptions, item
        inspector modes, drag behavior and responsive shell require separate
        product testing.
      </footer>
    </main>
  );
}
