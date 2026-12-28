import { ItemEditor } from "../features/items/ItemEditor";
import type { ItemInput } from "../features/items/context";
import { priorityLabel } from "../features/items/types";
import { createSignal, For, Show } from "solid-js";
import { Button, Notice } from "../components/ui";
import { Icon } from "../Icon";

const fixtureAreas = ["Work", "Home"].map((name) => ({ _id: name, name }));
type Lane = "Todo" | "In Progress" | "Done";
type Card = { id: string; title: string; lane: Lane };
const lanes: Lane[] = ["Todo", "In Progress", "Done"];

function LocalInspector(props: {
  layout: "docked" | "expanded" | "overlay";
  onClose?: () => void;
}) {
  const [mode, setMode] = createSignal<"create" | "view" | "edit">("view");
  const [saved, setSaved] = createSignal<ItemInput>({
    title: "Prepare project update",
    type: "Task",
    status: "Todo",
    areaId: "Work" as ItemInput["areaId"],
    priority: null,
    amount: null,
    description: "Draft the project update.",
    financialState: null,
    dueDate: "2026-12-27",
    parentId: null,
    tags: ["focus"],
  });
  const type = () => saved().type ?? "Unsorted";
  const [dirty, setDirty] = createSignal(false);
  const [archived, setArchived] = createSignal(false);
  const [history, setHistory] = createSignal(false);
  const [changes, setChanges] = createSignal(["Created fixture"]);
  const [child, setChild] = createSignal(true);
  const [link, setLink] = createSignal(true);
  const [confirmClose, setConfirmClose] = createSignal(false);
  const [open, setOpen] = createSignal(true);
  const [expanded, setExpanded] = createSignal(props.layout === "expanded");
  let closeButton: HTMLButtonElement | undefined;
  const close = () => {
    if (dirty()) {
      setConfirmClose(true);
      return;
    }
    setOpen(false);
    props.onClose?.();
  };
  const start = (next: "create" | "edit") => {
    setDirty(false);
    setMode(next);
  };
  const save = async (input: ItemInput) => {
    setSaved(input);
    setChanges([
      mode() === "create" ? "Created Item" : "Updated Item",
      ...changes(),
    ]);
    return true;
  };
  return (
    <div
      class={
        "gallery-live-inspector-frame gallery-layout-" +
        props.layout +
        (expanded() ? " is-expanded" : "")
      }
    >
      <Show
        when={open()}
        fallback={
          <Button
            onClick={() => {
              setOpen(true);
              queueMicrotask(() => closeButton?.focus());
            }}
          >
            Reopen inspector
          </Button>
        }
      >
        <aside
          class="item-inspector gallery-live-inspector"
          role={props.layout === "overlay" ? "dialog" : "region"}
          aria-label={props.layout + " local inspector"}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
            }
            if (e.key === "Tab" && props.layout === "overlay") {
              const elements = [
                ...e.currentTarget.querySelectorAll<HTMLElement>(
                  "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [href]",
                ),
              ].filter((el) => el.getClientRects().length > 0);
              if (!elements.length) return;
              const index = elements.indexOf(
                document.activeElement as HTMLElement,
              );
              if (e.shiftKey && index <= 0) {
                e.preventDefault();
                elements[elements.length - 1].focus();
              } else if (!e.shiftKey && index === elements.length - 1) {
                e.preventDefault();
                elements[0].focus();
              }
            }
          }}
        >
          <header class="inspector-header">
            <div>
              <span>
                <Icon
                  name={
                    mode() === "create"
                      ? "plus"
                      : archived()
                        ? "archive"
                        : "inbox"
                  }
                  size={18}
                />
              </span>
              <div>
                <small>
                  {archived()
                    ? "Archived Item"
                    : mode() === "create"
                      ? "New capture"
                      : "Item details"}
                </small>
                <h2>
                  {mode() === "create"
                    ? "New Item"
                    : type() === "Unsorted"
                      ? "Inbox Item"
                      : type()}
                </h2>
              </div>
            </div>
            <div class="gallery-inspector-actions">
              <button
                type="button"
                class="ui-icon-btn"
                aria-label={expanded() ? "Dock inspector" : "Expand inspector"}
                onClick={() => setExpanded(!expanded())}
              >
                <Icon name="grid" size={16} />
              </button>
              <button
                ref={closeButton}
                type="button"
                class="ui-icon-btn"
                aria-label="Close local inspector"
                onClick={close}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          </header>
          <Show when={confirmClose()}>
            <div class="gallery-discard" role="alert">
              <p>Discard unsaved changes?</p>
              <Button onClick={() => setConfirmClose(false)}>
                Keep editing
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setDirty(false);
                  setConfirmClose(false);
                  setOpen(false);
                  props.onClose?.();
                }}
              >
                Discard
              </Button>
            </div>
          </Show>
          <Show
            when={mode() !== "view"}
            fallback={
              <div class="item-view">
                <div
                  class="area-type-tabs"
                  role="group"
                  aria-label="Item panel"
                >
                  <button
                    type="button"
                    class={!history() ? "active" : ""}
                    aria-pressed={!history() ? "true" : "false"}
                    onClick={() => setHistory(false)}
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    class={history() ? "active" : ""}
                    aria-pressed={history() ? "true" : "false"}
                    onClick={() => setHistory(true)}
                  >
                    History
                  </button>
                </div>
                <Show
                  when={!history()}
                  fallback={
                    <section>
                      <h3>History</h3>
                      <For each={changes()}>
                        {(change) => <p>{change} - just now</p>}
                      </For>
                    </section>
                  }
                >
                  <div class="item-view-title">
                    <h3>{saved().title}</h3>
                  </div>
                  <div class="item-property-grid">
                    <For
                      each={[
                        ["Type", type()],
                        ["Area", saved().areaId || "Inbox"],
                        [
                          "Status",
                          saved().status ?? saved().financialState ?? "None",
                        ],
                        [
                          "Priority",
                          priorityLabel(saved().priority ?? undefined) ??
                            "None",
                        ],
                        ["Due Date", saved().dueDate ?? "None"],
                        ["Created", "Dec 27, 2026"],
                      ]}
                    >
                      {(row) => (
                        <div class="item-property-row">
                          <span class="item-property-icon">
                            <Icon name="folder" size={16} />
                          </span>
                          <span class="item-property-label">{row[0]}</span>
                          <span class="item-property-value">{row[1]}</span>
                        </div>
                      )}
                    </For>
                    <Show when={type() === "Expense" || type() === "Income"}>
                      <div class="item-property-row">
                        <span />
                        <span class="item-property-label">Amount</span>
                        <strong>{saved().amount ?? "0.00"}</strong>
                      </div>
                    </Show>
                  </div>
                  <details class="item-id">
                    <summary>Item ID</summary>
                    <code>local-fixture-1</code>
                  </details>
                  <div class="item-tag-list">
                    <For each={saved().tags}>
                      {(tag) => <span>#{tag}</span>}
                    </For>
                  </div>
                  <section class="item-description">
                    <span>Description</span>
                    <p>{saved().description ?? "No description"}</p>
                  </section>
                  <section class="item-children">
                    <header>
                      <span>Child Items</span>
                    </header>
                    <Show when={child()} fallback={<p>No child Items.</p>}>
                      <p>Research - Task - Todo</p>
                    </Show>
                    <Button onClick={() => setChild(!child())}>
                      {child() ? "Remove child" : "Add child"}
                    </Button>
                  </section>
                  <section>
                    <strong>Links</strong>
                    <Show when={link()} fallback={<p>No linked Items.</p>}>
                      <p>Related: Project notes</p>
                    </Show>
                    <Button onClick={() => setLink(!link())}>
                      {link() ? "Remove link" : "Add link"}
                    </Button>
                  </section>
                  <Show
                    when={archived()}
                    fallback={
                      <div class="gallery-row">
                        <Button onClick={() => start("edit")}>Edit</Button>
                        <Button
                          onClick={() => {
                            setArchived(true);
                            setChanges(["Archived Item", ...changes()]);
                          }}
                        >
                          Archive
                        </Button>
                      </div>
                    }
                  >
                    <Notice tone="warning">Archived - restore to edit.</Notice>
                    <Button
                      onClick={() => {
                        setArchived(false);
                        setChanges(["Restored Item", ...changes()]);
                      }}
                    >
                      Restore
                    </Button>
                  </Show>
                </Show>
                <Button onClick={() => start("create")}>New local Item</Button>
              </div>
            }
          >
            <ItemEditor
              initial={mode() === "edit" ? saved() : undefined}
              areas={fixtureAreas}
              parents={[{ _id: "parent", title: "Project", areaId: "Work" }]}
              tags={[{ name: "urgent" }]}
              hasChildren={mode() === "edit" && child()}
              setDirty={setDirty}
              onCancel={() => {
                if (dirty()) setConfirmClose(true);
                else setMode("view");
              }}
              onSave={save}
              onSaved={() => setMode("view")}
            />
          </Show>
        </aside>
      </Show>
    </div>
  );
}

function InspectorFlows() {
  const [overlay, setOverlay] = createSignal(false);
  let trigger: HTMLButtonElement | undefined;
  return (
    <section id="live-inspector" class="gallery-section">
      <span id="inspector-modes" />
      <h2>Local inspector flows</h2>
      <p class="gallery-note">
        Production item editor with local data and simulated read-only details.
        Create and edit each type, archive and restore, and inspect history,
        children and links. No workspace is accessed.
      </p>
      <div class="gallery-grid gallery-grid--wide">
        <For each={["docked", "expanded"] as const}>
          {(layout) => (
            <div class="gallery-sample">
              <div class="gallery-label">
                {layout} - interactive local fixture
              </div>
              <LocalInspector layout={layout} />
            </div>
          )}
        </For>
      </div>
      <div class="gallery-row">
        <button
          ref={trigger}
          class="ui-btn ui-btn--secondary"
          type="button"
          onClick={() => {
            setOverlay(true);
            queueMicrotask(() =>
              document
                .querySelector<HTMLButtonElement>(
                  '.gallery-modal-inspector [aria-label="Close local inspector"]',
                )
                ?.focus(),
            );
          }}
        >
          Open narrow overlay inspector
        </button>
      </div>
      <Show when={overlay()}>
        <div class="gallery-modal-inspector">
          <LocalInspector
            layout="overlay"
            onClose={() => {
              setOverlay(false);
              queueMicrotask(() => trigger?.focus());
            }}
          />
        </div>
      </Show>
    </section>
  );
}

function BoardFlow() {
  const [cards, setCards] = createSignal<Card[]>([
    { id: "a", title: "Plan project", lane: "Todo" },
    { id: "b", title: "Research", lane: "Todo" },
    { id: "c", title: "Writing a draft", lane: "In Progress" },
  ]);
  const [drag, setDrag] = createSignal("");
  const [target, setTarget] = createSignal("");
  const [message, setMessage] = createSignal("");
  function move(id: string, lane: Lane, before?: string) {
    const item = cards().find((x) => x.id === id);
    if (!item) return;
    const next = cards().filter((x) => x.id !== id);
    const index = before ? next.findIndex((x) => x.id === before) : -1;
    next.splice(index < 0 ? next.length : index, 0, { ...item, lane });
    setCards(next);
    setMessage(item.title + " moved to " + lane);
    setDrag("");
    setTarget("");
  }
  return (
    <section id="local-board" class="gallery-section">
      <h2>Interactive local board</h2>
      <p class="gallery-note">
        Drag a task onto a lane or above a card. Use each card's Move to menu
        for the keyboard equivalent. The archive bin is an invalid drop target.
      </p>
      <div class="gallery-sample">
        <div
          class="personal-board"
          data-layout="Board"
          data-density="Comfortable"
        >
          <div class="personal-lanes gallery-live-lanes">
            <For each={lanes}>
              {(lane) => (
                <section
                  class={
                    target() === lane ? "valid-lane gallery-lane-target" : ""
                  }
                  aria-label={lane + " lane"}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setTarget(lane);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    move(drag(), lane);
                  }}
                >
                  <h3>
                    <i data-status={lane} />
                    {lane}
                  </h3>
                  <For each={cards().filter((x) => x.lane === lane)}>
                    {(card) => (
                      <article
                        draggable="true"
                        class={drag() === card.id ? "lifted" : ""}
                        onDragStart={(e) => {
                          setDrag(card.id);
                          e.dataTransfer?.setData("text/plain", card.id);
                        }}
                        onDragEnd={() => {
                          setDrag("");
                          setTarget("");
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setTarget(card.id);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          move(drag(), lane, card.id);
                        }}
                      >
                        <div
                          class={target() === card.id ? "gallery-before" : ""}
                        >
                          <strong>{card.title}</strong>
                          <small>Task</small>
                          <label>
                            Move to{" "}
                            <select
                              aria-label={"Move " + card.title + " to"}
                              value={card.lane}
                              onChange={(e) =>
                                move(card.id, e.currentTarget.value as Lane)
                              }
                            >
                              <For each={lanes}>
                                {(x) => <option>{x}</option>}
                              </For>
                            </select>
                          </label>
                          <button
                            type="button"
                            disabled={
                              cards().filter((x) => x.lane === lane)[0]?.id ===
                              card.id
                            }
                            onClick={() => {
                              const same = cards().filter(
                                (x) => x.lane === lane,
                              );
                              const i = same.findIndex((x) => x.id === card.id);
                              if (i > 0) move(card.id, lane, same[i - 1].id);
                            }}
                          >
                            Move earlier
                          </button>
                        </div>
                      </article>
                    )}
                  </For>
                </section>
              )}
            </For>
            <section
              class="gallery-invalid-lane"
              aria-label="Invalid archive target"
              onDragOver={(e) => {
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
                setTarget("invalid");
              }}
            >
              <h3>Archive</h3>
              <p>
                {target() === "invalid" ? "Cannot drop here" : "Invalid target"}
              </p>
            </section>
          </div>
        </div>
        <p role="status">{message()}</p>
      </div>
    </section>
  );
}

export default function GalleryFlows() {
  return (
    <>
      <InspectorFlows />
      <BoardFlow />
    </>
  );
}
