import { createSignal, For, Show } from "solid-js";
import type { FunctionArgs } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { createMutation, userError } from "../../convex";
import { useItems, type ItemView } from "./context";
import { useItemPanelRoute } from "./routing";

const labels = {
  blockedBy: "Blocked by",
  related: "Related to",
  evidence: "Evidence",
};
export function ItemLinks(props: { item: ItemView }) {
  const items = useItems(),
    panel = useItemPanelRoute();
  const mutate = createMutation(api.items.linkItem);
  const [error, setError] = createSignal("");
  const [kind, setKind] = createSignal<keyof typeof labels>("related");
  const update = async (
    change: FunctionArgs<typeof api.items.linkItem>["change"],
  ) => {
    setError("");
    try {
      await mutate({
        itemId: props.item._id,
        expectedUpdatedAt: props.item.updatedAt,
        change,
      });
      return true;
    } catch (e) {
      setError(userError(e, "Could not update this link. Check your connection and try again."));
      return false;
    }
  };
  const options = () =>
    items.activeItems.filter(
      (t) =>
        t._id !== props.item._id &&
        !t._id.startsWith("temp-") &&
        (kind() !== "blockedBy" || t.type === "Task"),
    );
  return (
    <details class="item-links">
      <summary>
        Links &amp; dependencies ·{" "}
        {(props.item.relations?.length ?? 0) +
          Number(!!props.item.referenceUrl)}
      </summary>
      <Show when={error()}>
        <p role="alert">{error()}</p>
      </Show>
      <For each={props.item.relations}>
        {(r) => (
          <div>
            <span>{labels[r.kind]}</span>
            <button
              disabled={!items.itemById(r.target)}
              onClick={() => panel.openItem(r.target)}
            >
              {items.itemById(r.target)?.title ?? "Unavailable item"}
            </button>
            <button
              disabled={mutate.pending()}
              onClick={() => void update({ ...r, remove: true })}
            >
              Unlink
            </button>
          </div>
        )}
      </For>
      <For
        each={items.activeItems.filter((row) =>
          row.relations?.some((r) => r.target === props.item._id),
        )}
        keyed={items.key}
      >
        {(row) => (
          <div>
            <span>
              {row().relations?.some(
                (r) => r.target === props.item._id && r.kind === "blockedBy",
              )
                ? "Blocks"
                : "Linked from"}
            </span>
            <button onClick={() => panel.openItem(row()._id)}>
              {row().title}
            </button>
          </div>
        )}
      </For>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const target = options().find(
            (t) => t._id === new FormData(form).get("target"),
          );
          if (
            target &&
            (await update({ kind: kind(), target: target._id, remove: false }))
          )
            (form.elements.namedItem("target") as HTMLSelectElement).value = "";
        }}
      >
        <select
          aria-label="Relationship"
          value={kind()}
          onChange={(e) =>
            setKind(e.currentTarget.value as keyof typeof labels)
          }
        >
          <option value="related">Related to</option>
          <option value="evidence">Evidence</option>
          <Show when={props.item.type === "Task"}>
            <option value="blockedBy">Blocked by</option>
          </Show>
        </select>
        <select name="target" required aria-label="Linked item">
          <option value="">Select item</option>
          <For each={options()} keyed={items.key}>
            {(t) => (
              <option value={t()._id}>
                {t().title} · {t()._id.slice(-5)}
              </option>
            )}
          </For>
        </select>
        <button disabled={mutate.pending()}>Link</button>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void update({
            kind: "reference",
            value: String(new FormData(e.currentTarget).get("value") ?? ""),
          });
        }}
      >
        <input
          name="value"
          type="url"
          required
          aria-label="Reference URL"
          placeholder="https://…"
          value={props.item.referenceUrl ?? ""}
        />
        <button disabled={mutate.pending()}>Save</button>
        <Show when={props.item.referenceUrl}>
          <button
            type="button"
            disabled={mutate.pending()}
            onClick={() => void update({ kind: "reference", value: "" })}
          >
            Unlink
          </button>
        </Show>
      </form>
    </details>
  );
}
