import {
  action,
  createOptimisticStore,
  createSignal,
  For,
  Show,
  until,
} from "solid-js";
import { nanoid } from "nanoid";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { createMutation, createQuery, toError } from "../convex";
import { Icon } from "../Icon";
import { Notice, createInlineCreate } from "../components/ui";
import { ItemTableHeader, ItemTableRow } from "../features/items/ItemTable";
import { useItems } from "../features/items/context";
import { useItemPanelRoute } from "../features/items/routing";
import { useWorkspaces } from "../features/workspaces/context";
import "./Organization.css";
import "./Retrieval.css";

export default function Tags() {
  const workspaces = useWorkspaces();
  const items = useItems();
  const panel = useItemPanelRoute();
  const source = createQuery(
    api.tags.listWithCounts,
    () => {
      const workspaceId = workspaces.state.activeWorkspaceId;
      return workspaceId ? { workspaceId } : "skip";
    },
    { initialValue: [] },
  );
  const [tags, setTags] = createOptimisticStore<
    Array<Doc<"tags"> & { itemCount: number; countIsLimited: boolean }>
  >(() => source() ?? [], [], { key: "_id" });
  const renameMutation = createMutation(api.tags.rename);
  const removeMutation = createMutation(api.tags.remove);
  const createTagMutation = createMutation(api.tags.create);
  const [selected, setSelected] = createSignal<string | null>(null);
  const [editing, setEditing] = createSignal<string | null>(null);
  const [name, setName] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  const isOwner = () => workspaces.activeWorkspace()?.role === "owner";
  const selectedTag = () =>
    tags.find((tag) => tag._id === selected()) ?? tags[0];
  const taggedItems = () => {
    const tag = selectedTag();
    if (!tag) return [];
    return items.activeItems.filter((item) =>
      item.tags.some((value) => value.toLowerCase() === tag.normalizedName),
    );
  };
  const beginRename = (tagId: Id<"tags">, currentName: string) => {
    setEditing(tagId);
    setName(currentName);
    setError(null);
  };
  const saveRename = async (tagId: Id<"tags">) => {
    try {
      await renameMutation({ tagId, name: name() });
      setEditing(null);
    } catch (reason) {
      setError(toError(reason).message);
    }
  };
  const remove = async (tagId: Id<"tags">) => {
    try {
      await removeMutation({ tagId });
      if (selected() === tagId) setSelected(null);
    } catch (reason) {
      setError(toError(reason).message);
    }
  };
  const createTag = action(function* (rawName: string) {
    const workspaceId = workspaces.state.activeWorkspaceId;
    if (!workspaceId) return false;
    setError(null);
    const displayName = rawName.trim().replace(/^#+/, "").replace(/\s+/g, " ");
    const normalizedName = displayName.toLowerCase();
    const tempId = `temp-${nanoid()}` as Id<"tags">;
    const now = Date.now();
    setTags((draft) => {
      const temp: Doc<"tags"> & {
        itemCount: number;
        countIsLimited: boolean;
      } = {
        _id: tempId,
        _creationTime: now,
        workspaceId,
        name: displayName,
        normalizedName,
        createdAt: now,
        itemCount: 0,
        countIsLimited: false,
      };
      const index = draft.findIndex(
        (tag) => tag.normalizedName > normalizedName,
      );
      if (index === -1) draft.push(temp);
      else draft.splice(index, 0, temp);
    });
    setSelected(tempId);
    try {
      const created = yield createTagMutation({
        workspaceId,
        name: displayName,
      });
      setSelected(created._id);
      try {
        yield until(
          () => (source() ?? []).some((tag) => tag._id === created._id),
          { timeout: 10_000 },
        );
      } catch {
        // Confirmation timed out; the live subscription still lands the row.
      }
      return true;
    } catch (reason) {
      setError(toError(reason).message);
      return false;
    }
  });
  const inlineTag = createInlineCreate((name) => createTag(name));

  return (
    <section class="organization-page">
      <header class="organization-header">
        <h2>Tags</h2>
      </header>
      <Show when={error()}>
        {(message) => <Notice tone="error">{message()}</Notice>}
      </Show>
      <div class="tag-layout">
        <div class="tag-list">
          <For each={tags} keyed={(tag) => tag._id}>
            {(tag) => (
              <article
                class={[
                  "tag-card",
                  { selected: selectedTag()?._id === tag()._id },
                ]}
              >
                <button type="button" onClick={() => setSelected(tag()._id)}>
                  <Icon name="tag" size={15} />
                  <span>{tag().name}</span>
                </button>
                <small>{tag().countIsLimited ? "300+" : tag().itemCount}</small>
                <Show
                  when={editing() === tag()._id}
                  fallback={
                    <div class="tag-actions">
                      <button
                        type="button"
                        disabled={
                          workspaces.activeWorkspace()?.role !== "owner"
                        }
                        onClick={() => beginRename(tag()._id, tag().name)}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        disabled={
                          tag().itemCount > 0 ||
                          workspaces.activeWorkspace()?.role !== "owner"
                        }
                        title={
                          tag().itemCount > 0
                            ? "Remove this Tag from its Items first"
                            : "Delete unused Tag"
                        }
                        onClick={() => remove(tag()._id)}
                      >
                        Delete
                      </button>
                    </div>
                  }
                >
                  <form
                    class="tag-edit"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void saveRename(tag()._id);
                    }}
                  >
                    <input
                      value={name()}
                      onInput={(event) => setName(event.currentTarget.value)}
                      aria-label={`Rename ${tag().name}`}
                    />
                    <button type="submit">Save</button>
                  </form>
                </Show>
              </article>
            )}
          </For>
          <Show when={isOwner()}>
            <Show
              when={inlineTag.open()}
              fallback={
                <button
                  type="button"
                  ref={inlineTag.addButtonRef}
                  class="tag-add-card"
                  aria-label="Create a new Tag"
                  onClick={inlineTag.openCreate}
                >
                  <Icon name="plus" size={18} />
                </button>
              }
            >
              <form
                class="tag-card tag-inline-create"
                onSubmit={inlineTag.submit}
                onKeyDown={inlineTag.onKeyDown}
              >
                <Icon name="tag" size={15} />
                <input
                  ref={inlineTag.inputRef}
                  value={inlineTag.name()}
                  maxlength="40"
                  aria-label="New Tag name"
                  onInput={(event) =>
                    inlineTag.setName(event.currentTarget.value)
                  }
                />
              </form>
            </Show>
          </Show>
        </div>
        <div class="tag-results item-table-shell">
          <div class="tag-result-heading">
            <h3>#{selectedTag()?.name ?? "Select a Tag"}</h3>
            <small>{taggedItems().length} active Items</small>
          </div>
          <Show
            when={taggedItems().length > 0}
            fallback={<p class="search-empty">No active Items use this Tag.</p>}
          >
            <ItemTableHeader />
            <div class="area-product-list">
              <For each={taggedItems()} keyed={(item) => item._id}>
                {(item) => (
                  <section class="area-family">
                    <ItemTableRow
                      item={item()}
                      onOpen={(id) => panel.openItem(id)}
                      onToggleTask={(id, done) =>
                        void items.setTaskDone(id, done)
                      }
                    />
                  </section>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
    </section>
  );
}
