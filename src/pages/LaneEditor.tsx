import { createSignal, For, Show, untrack } from "solid-js";
import { nanoid } from "nanoid";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { defaults, type Lane } from "../../convex/lib/board";
import { createMutation, toError } from "../convex";
import { Modal, Button } from "../components/ui";

export function LaneEditor(props: {
  areaId: Id<"areas">;
  lanes: Lane[];
  revision: number;
  close: () => void;
}) {
  const snapshot = untrack(() => ({
    areaId: props.areaId,
    revision: props.revision,
  }));
  const [draft, setDraft] = createSignal<Lane[]>(
    untrack(() => props.lanes.map((l) => ({ ...l }))),
  );
  const [error, setError] = createSignal("");
  const save = createMutation(api.areas.configureBoard);
  const change = (id: string, patch: Partial<Lane>) =>
    setDraft((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  const shift = (id: string, n: number) =>
    setDraft((rows) => {
      const copy = rows.slice(),
        i = copy.findIndex((l) => l.id === id);
      copy.splice(i + n, 0, ...copy.splice(i, 1));
      return copy;
    });
  return (
    <Modal
      open
      title="Board lanes"
      showCloseButton
      onOpenChange={(open) => {
        if (!open) props.close();
      }}
    >
      <form
        class="lane-editor"
        onSubmit={async (event) => {
          event.preventDefault();
          if (save.pending()) return;
          try {
            await save({ ...snapshot, lanes: draft() });
            props.close();
          } catch (e) {
            setError(toError(e).message);
          }
        }}
      >
        <p>
          Each lane counts as one task status. Removing a lane returns its tasks
          to the matching default lane.
        </p>
        <label>
          <input
            type="checkbox"
            checked={draft().some((l) => l.id === "lane-backlog1")}
            onChange={(event) => {
              const enabled = event.currentTarget.checked;
              setDraft((rows) =>
                enabled
                  ? [
                      { id: "lane-backlog1", name: "Backlog", status: "Todo" },
                      ...rows,
                    ]
                  : rows.filter((l) => l.id !== "lane-backlog1"),
              );
            }}
          />{" "}
          Include Backlog as the first lane for this Area
        </label>
        <For each={draft()} keyed={(row) => row.id}>
          {(row) => {
            const base = () =>
              defaults.some((l) => l.id === row().id) ||
              row().id === "lane-backlog1";
            return (
              <div>
                <input
                  aria-label="Lane name"
                  required
                  maxlength="60"
                  value={row().name}
                  onInput={(e) =>
                    change(row().id, { name: e.currentTarget.value })
                  }
                />
                <select
                  aria-label="Counts as"
                  disabled={base()}
                  value={row().status}
                  onChange={(e) =>
                    change(row().id, {
                      status: e.currentTarget.value as Lane["status"],
                    })
                  }
                >
                  <For each={defaults}>
                    {(l) => <option value={l.status}>{l.name}</option>}
                  </For>
                </select>
                <button
                  type="button"
                  aria-label={"Move " + row().name + " left"}
                  disabled={
                    draft()[0].id === row().id ||
                    (draft()[0].id === "lane-backlog1" &&
                      draft()[1]?.id === row().id)
                  }
                  onClick={() => shift(row().id, -1)}
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label={"Move " + row().name + " right"}
                  disabled={
                    draft().at(-1)?.id === row().id ||
                    row().id === "lane-backlog1"
                  }
                  onClick={() => shift(row().id, 1)}
                >
                  →
                </button>
                <button
                  type="button"
                  aria-label={"Remove " + row().name}
                  disabled={base()}
                  onClick={() =>
                    setDraft((rows) => rows.filter((l) => l.id !== row().id))
                  }
                >
                  ×
                </button>
              </div>
            );
          }}
        </For>
        <Show when={error()}>
          <p role="alert">{error()}</p>
        </Show>
        <footer>
          <button
            type="button"
            disabled={draft().length >= 24}
            onClick={() =>
              setDraft((rows) => [
                ...rows,
                { id: "lane-" + nanoid(), status: "Todo", name: "" },
              ])
            }
          >
            + Add lane
          </button>
          <Button type="submit" variant="primary" disabled={save.pending()}>
            Save lanes
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
