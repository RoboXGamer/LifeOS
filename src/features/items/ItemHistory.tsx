import { createSignal, For, Show } from "solid-js";
import { api } from "../../../convex/_generated/api";
import { createQuery } from "../../convex";
import { itemInput } from "./board";
import { useItems, type ItemView } from "./context";

export function ItemHistory(props: { item: ItemView }) {
  const items = useItems();
  const [busy, setBusy] = createSignal(false);
  const history = createQuery(
    api.items.history,
    () => ({ itemId: props.item._id }),
    { initialValue: [] },
  );
  return (
    <section class="item-history">
      <Show when={history.ready()} fallback={<p>Loading…</p>}>
        <For
          each={history()?.filter((r) => r.itemId === props.item._id)}
          keyed={(revision) => revision._id}
          fallback={<p>No recorded changes yet.</p>}
        >
          {(revision) => {
            const restore = async (field: "title" | "description") => {
              if (
                busy() ||
                props.item.archived ||
                revision().itemId !== props.item._id
              )
                return;
              setBusy(true);
              try {
                await items.updateItem(props.item._id, {
                  ...itemInput(props.item),
                  [field]: revision()[field] ?? null,
                });
              } finally {
                setBusy(false);
              }
            };
            return (
              <details>
                <summary>
                  {revision().reason} ·{" "}
                  {new Date(revision().at).toLocaleString()}
                </summary>
                <strong>{revision().title}</strong>
                <p>{revision().description || "No description"}</p>
                <small>
                  {[
                    revision().status,
                    revision().dueDate,
                    revision().priority && "P" + revision().priority,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                <Show
                  when={
                    !props.item.archived &&
                    revision().title !== props.item.title
                  }
                >
                  <button
                    disabled={busy()}
                    onClick={() => void restore("title")}
                  >
                    Restore title
                  </button>
                </Show>
                <Show
                  when={
                    !props.item.archived &&
                    revision().description !== props.item.description
                  }
                >
                  <button
                    disabled={busy()}
                    onClick={() => void restore("description")}
                  >
                    Restore description
                  </button>
                </Show>
              </details>
            );
          }}
        </For>
      </Show>
    </section>
  );
}
