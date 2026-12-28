import { For, createSignal, type Element } from "solid-js";
import { AreaCard, AreaViewToggle, type AreaView } from "../features/AreaCard";
import { InboxCapture } from "../features/items/InboxCapture";
import { TaskCompletion } from "../features/items/TaskCompletion";

export function Comparison(props: {
  title: string;
  states: readonly string[];
  wide?: boolean;
  render: (state: string) => Element;
}) {
  return (
    <div
      class="gallery-state-family"
      id={"compare-" + props.title.toLowerCase().replaceAll(" ", "-")}
    >
      <h3>{props.title}</h3>
      <div
        class={[
          "gallery-state-cells",
          { "gallery-state-cells--wide": props.wide },
        ]}
      >
        <For each={props.states}>
          {(state) => (
            <div class="gallery-state-cell">
              <small>{state}</small>
              <div
                inert
                data-preview={state.endsWith("focus") ? "focus" : state}
              >
                {props.render(state)}
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

export default function GalleryFeatureStates() {
  const [done, setDone] = createSignal(false);
  const [view, setView] = createSignal<AreaView>("grid");
  const [draft, setDraft] = createSignal("");
  const [saved, setSaved] = createSignal("");
  return (
    <section id="feature-states" class="gallery-section">
      <h2>Feature control states</h2>
      <p class="gallery-note">
        Production components with local data. Compare the same controls below
        or try the <a href="#areas">Areas</a> and <a href="#shell">Inbox</a>{" "}
        layouts.
      </p>
      <div class="gallery-state-grid">
        <Comparison
          title="Inbox capture"
          wide
          states={["empty", "hover", "focus", "filled", "filled + focus"]}
          render={(state) => (
            <InboxCapture
              value={state.startsWith("filled") ? "Plan next week" : ""}
              onInput={() => {}}
              onCapture={() => {}}
            />
          )}
        />
        <Comparison
          title="Area card"
          wide
          states={[
            "default",
            "hover",
            "focus",
            "pending",
            "long name",
            "drop target",
          ]}
          render={(state) => (
            <div class="areas-grid view-grid">
              <AreaCard
                href="#areas"
                name={
                  state === "long name"
                    ? "Personal projects and professional development"
                    : "Work"
                }
                color="#5a45e5"
                icon="briefcase"
                pending={state === "pending"}
                target={state === "drop target"}
                onArchive={() => {}}
              />
            </div>
          )}
        />
        <Comparison
          title="Area view"
          states={["grid", "list"]}
          render={(state) => (
            <AreaViewToggle
              view={state === "grid" ? "grid" : "list"}
              onChange={() => {}}
            />
          )}
        />
        <Comparison
          title="Task completion"
          states={["open", "done", "disabled", "assignments"]}
          render={(state) => (
            <TaskCompletion
              title="Plan project"
              done={state === "done"}
              disabled={state === "disabled"}
              onToggle={() => {}}
              onAssignments={state === "assignments" ? () => {} : undefined}
            />
          )}
        />
        <div class="gallery-state-family">
          <h3>Try it</h3>
          <div class="gallery-grid">
            <div class="gallery-stack">
              <InboxCapture
                value={draft()}
                onInput={setDraft}
                onCapture={(title) => {
                  setSaved(title);
                  setDraft("");
                }}
              />
              <p role="status">
                {saved()
                  ? "Captured locally · " + saved()
                  : "Press Enter to capture."}
              </p>
            </div>
            <div class="gallery-row">
              <AreaViewToggle view={view()} onChange={setView} />
              <TaskCompletion
                title="Plan project"
                done={done()}
                onToggle={setDone}
              />
              {done() ? "Done" : "Plan project"}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
