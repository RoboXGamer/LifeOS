import {
  action,
  createOptimisticStore,
  createSignal,
  For,
  Show,
  until,
} from "solid-js";
import { nanoid } from "nanoid";
import { useLocation } from "@solidjs/router";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { createMutation, createQuery, toError } from "../convex";
import { Icon } from "../Icon";
import {
  Notice,
  LoadingRegion,
  Skeleton,
  createInlineCreate,
} from "../components/ui";
import { ItemTableHeader, ItemTableRow } from "../features/items/ItemTable";
import { useItems } from "../features/items/context";
import { useItemPanelRoute } from "../features/items/routing";
import { useWorkspaces } from "../features/workspaces/context";
import "./Organization.css";
import "./Retrieval.css";

import { createIdentity } from "../features/optimisticIdentity";

type TagWithCount = Doc<"tags"> & {
  itemCount: number;
  countIsLimited: boolean;
};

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
  const [rawTags, setTags] = createOptimisticStore<
    Array<Doc<"tags"> & { itemCount: number; countIsLimited: boolean }>
  >(() => source() ?? [], [], { key: "_id" });
  const identity = createIdentity<TagWithCount>(
    () => workspaces.state.activeWorkspaceId ?? "",
    (row) => row._id,
  );
  const tags = () =>
    identity.rows(
      rawTags.filter(
        (row) => row.workspaceId === workspaces.state.activeWorkspaceId,
      ),
    );
  const renameMutation = createMutation(api.tags.rename);
  const removeMutation = createMutation(api.tags.remove);
  const createTagMutation = createMutation(api.tags.create);
  const location = useLocation();
  const [selected, setSelected] = createSignal<string | null>(() =>
    typeof location.query.tag === "string" ? location.query.tag : null,
  );
  const [editing, setEditing] = createSignal<string | null>(null);
  const [menuFor, setMenuFor] = createSignal<string | null>(null);
  const [name, setName] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  const isOwner = () => workspaces.activeWorkspace()?.role === "owner";
  const selectedTag = () =>
    tags().find((tag) => tag._id === selected()) ?? tags()[0];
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
    if (tagId.startsWith("temp-")) return;
    try {
      await renameMutation({ tagId, name: name() });
      setEditing(null);
    } catch (reason) {
      setError(toError(reason).message);
    }
  };
  const remove = async (tagId: Id<"tags">) => {
    if (tagId.startsWith("temp-")) return;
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
    identity.begin(tempId, rawTags);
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
      identity.resolve(tempId, created._id);
      setTags((draft) => {
        if (draft.some((tag) => tag._id === created._id))
          return draft.filter((tag) => tag._id !== tempId);
        const temp = draft.find((tag) => tag._id === tempId);
        if (temp) Object.assign(temp, created);
      });
      setSelected(created._id);
      try {
        yield until(
          () =>
            workspaceId !== workspaces.state.activeWorkspaceId ||
            (source() ?? []).some((tag) => tag._id === created._id),
          { timeout: 10_000 },
        );
      } catch {
        // Confirmation timed out; the live subscription still lands the row.
      }
      return true;
    } catch (reason) {
      identity.reject(tempId);
      setError(toError(reason).message);
      return false;
    }
  });
  const inlineTag = createInlineCreate((name) => createTag(name));
  const [menuPos, setMenuPos] = createSignal({ top: 0, left: 0 });
  const toggleMenu = (tagId: string, event: MouseEvent) => {
    if (tagId.startsWith("temp-")) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    setMenuPos({
      top: rect.bottom + 6,
      left: Math.max(8, Math.min(rect.right - 160, window.innerWidth - 168)),
    });
    setMenuFor((current) => (current === tagId ? null : tagId));
  };
  const tagMenu = (tag: TagWithCount) => (
    <div
      class="tag-pill-menu"
      role="menu"
      aria-label={`Actions for ${tag.name}`}
      style={{ top: `${menuPos().top}px`, left: `${menuPos().left}px` }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setMenuFor(null);
          beginRename(tag._id, tag.name);
        }}
      >
        <Icon name="edit" size={14} /> Rename
      </button>
      <button
        type="button"
        role="menuitem"
        class="danger"
        disabled={tag.itemCount > 0}
        title={
          tag.itemCount > 0
            ? "Remove this Tag from its Items first"
            : "Delete unused Tag"
        }
        onClick={() => {
          setMenuFor(null);
          void remove(tag._id);
        }}
      >
        <Icon name="trash" size={14} /> Delete
      </button>
    </div>
  );

  return (
    <section class="organization-page">
      <header class="organization-header">
        <div>
          <h2>Tags</h2>
          <p class="organization-subtitle">Choose a tag to see its items</p>
        </div>
      </header>
      <Show when={menuFor()}>
        <button
          type="button"
          class="tag-menu-backdrop"
          aria-label="Close tag actions"
          onClick={() => setMenuFor(null)}
        />
      </Show>
      <Show when={error()}>
        {(message) => <Notice tone="error">{message()}</Notice>}
      </Show>
      <LoadingRegion
        ready={source.ready()}
        fallback={<Skeleton decorative variant="row" count={3} />}
      >
        <div class="tag-layout">
          <div class="tag-list">
            <For each={tags()} keyed={identity.key}>
              {(tag) => (
                <article
                  data-motion-key={identity.key(tag())}
                  class={[
                    "tag-pill",
                    { selected: selectedTag()?._id === tag()._id },
                  ]}
                >
                  <Show
                    when={editing() === tag()._id}
                    fallback={
                      <>
                        <button
                          type="button"
                          class="tag-pill__main"
                          onClick={() => setSelected(tag()._id)}
                        >
                          <span class="tag-pill__hash">#</span>
                          <span class="tag-pill__name">{tag().name}</span>
                          <span class="tag-pill__count">
                            {tag().countIsLimited ? "300+" : tag().itemCount}
                          </span>
                        </button>
                        <Show when={isOwner()}>
                          <button
                            type="button"
                            class="tag-pill__overflow"
                            aria-label={`Tag actions for ${tag().name}`}
                            aria-expanded={
                              menuFor() === tag()._id ? "true" : "false"
                            }
                            onClick={(event) => toggleMenu(tag()._id, event)}
                          >
                            <Icon name="more" size={15} />
                          </button>
                          <Show when={menuFor() === tag()._id}>
                            {tagMenu(tag())}
                          </Show>
                        </Show>
                      </>
                    }
                  >
                    <form
                      class="tag-pill__edit"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveRename(tag()._id);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setEditing(null);
                      }}
                    >
                      <span class="tag-pill__hash">#</span>
                      <input
                        value={name()}
                        maxlength="40"
                        autofocus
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
                    class="tag-add-pill"
                    aria-label="Create a new Tag"
                    onClick={inlineTag.openCreate}
                  >
                    <Icon name="plus" size={14} /> New tag
                  </button>
                }
              >
                <form
                  class="tag-pill tag-inline-create"
                  onSubmit={inlineTag.submit}
                  onKeyDown={inlineTag.onKeyDown}
                >
                  <span class="tag-pill__hash">#</span>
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
              <div class="tag-result-title">
                <h3>#{selectedTag()?.name ?? "Select a Tag"}</h3>
                <Show when={selectedTag()}>
                  {(tag) => (
                    <Show when={isOwner()}>
                      <span class="tag-heading-menu-wrap">
                        <button
                          type="button"
                          class="tag-heading-overflow"
                          aria-label={`Tag actions for ${tag().name}`}
                          aria-expanded={
                            menuFor() === tag()._id ? "true" : "false"
                          }
                          onClick={(event) => toggleMenu(tag()._id, event)}
                        >
                          <Icon name="more" size={16} />
                        </button>
                        <Show when={menuFor() === tag()._id}>
                          {tagMenu(tag())}
                        </Show>
                      </span>
                    </Show>
                  )}
                </Show>
              </div>
              <small>{taggedItems().length} active Items</small>
            </div>
            <Show
              when={taggedItems().length > 0}
              fallback={
                <p class="search-empty">No active Items use this Tag.</p>
              }
            >
              <ItemTableHeader />
              <div class="area-product-list">
                <For each={taggedItems()} keyed={items.key}>
                  {(item) => (
                    <section
                      data-motion-key={items.key(item())}
                      class="area-family"
                    >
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
      </LoadingRegion>
    </section>
  );
}
