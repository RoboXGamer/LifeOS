import { ActionMenu } from "../components/ui/ActionMenu";
import {
  action,
  createOptimisticStore,
  createSignal,
  flush,
  For,
  Show,
  until,
} from "solid-js";
import { nanoid } from "nanoid";
import { useLocation } from "@solidjs/router";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { createMutation, createQuery } from "../convex";
import { Icon } from "../Icon";
import {
  Notice,
  LoadingRegion,
  Skeleton,
  createInlineCreate,
} from "../components/ui";
import { ItemTable, ItemTableRow } from "../features/items/ItemTable";
import { useItems } from "../features/items/context";
import { useItemPanelRoute } from "../features/items/routing";
import { useWorkspaces } from "../features/workspaces/context";
import "./Organization.css";
import "./Retrieval.css";
import { FailedCaptures } from "../components/ui/failedCaptures";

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
    identity
      .rows(
        rawTags.filter(
          (row) => row.workspaceId === workspaces.state.activeWorkspaceId,
        ),
      )
      .sort((a, b) => a.createdAt - b.createdAt || a._creationTime - b._creationTime);
  const renameMutation = createMutation(api.tags.rename);
  const removeMutation = createMutation(api.tags.remove);
  const createTagMutation = createMutation(api.tags.create);
  const location = useLocation();
  const [selected, setSelected] = createSignal<string | null>(() =>
    typeof location.query.tag === "string" ? location.query.tag : null,
  );
  const [editing, setEditing] = createSignal<string | null>(null);
  const [name, setName] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  const isOwner = () => workspaces.activeWorkspace()?.role === "owner";
  const selectedTag = () =>
    tags().find(
      (tag) => tag._id === selected() || identity.key(tag) === selected(),
    ) ?? tags()[0];
  const validate = (value: string, except?: string) => {
    const normalized = value
      .trim()
      .replace(/^#+/, "")
      .replace(/\s+/g, " ")
      .toLowerCase();
    if (!/^[a-z0-9][a-z0-9 _-]{0,39}$/.test(normalized))
      return "Start with a letter or number. Use letters, numbers, spaces, _ or -.";
    if (tags().some((t) => t._id !== except && t.normalizedName === normalized))
      return "That tag already exists.";
    return null;
  };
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
    const issue = validate(name(), tagId);
    setError(issue);
    if (issue) return;
    try {
      await renameMutation({ tagId, name: name() });
      setEditing(null);
    } catch {
      setError("Could not rename this tag. Check the name and try again.");
    }
  };
  const remove = async (tagId: Id<"tags">) => {
    if (tagId.startsWith("temp-")) return;
    try {
      await removeMutation({ tagId });
      if (selected() === tagId) setSelected(null);
    } catch {
      setError("Could not delete this tag. Remove it from any items first.");
    }
  };
  const createTag = action(function* (rawName: string, tempId: Id<"tags">) {
    const workspaceId = workspaces.state.activeWorkspaceId;
    if (!workspaceId) return false;
    setError(null);
    const displayName = rawName.trim().replace(/^#+/, "").replace(/\s+/g, " ");
    const normalizedName = displayName.toLowerCase();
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
      draft.push(temp);
    });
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
    } catch {
      identity.reject(tempId);
      setError("Could not create this tag. Check the name and try again.");
      return false;
    }
  });
  const inlineTag = createInlineCreate(async (name) => {
    const issue = validate(name);
    setError(issue);
    if (issue) return false;
    const tempId = `temp-${nanoid()}` as Id<"tags">;
    const key = workspaces.state.activeWorkspaceId + "/" + tempId;
    const previous = selected();
    setSelected(key);
    flush();
    const saved = await createTag(name, tempId);
    if (!saved) {
      setSelected((value) => (value === key ? previous : value));
    }
    return saved;
  }, () => workspaces.state.activeWorkspaceId ?? "", "tags");
  const tagMenu = (tag: TagWithCount, triggerClass: string) => (
    <ActionMenu
      label={`Tag actions for ${tag.name}`}
      triggerClass={triggerClass}
      disabled={tag._id.startsWith("temp-")}
      actions={[
        { label: "Rename", icon: "edit", onSelect: () => beginRename(tag._id, tag.name) },
        {
          label: "Delete", icon: "trash", danger: true,
          disabled: tag.itemCount > 0,
          reason: "Remove this tag from its items first.",
          onSelect: () => void remove(tag._id),
        },
      ]}
    />
  );

  return (
    <section class="organization-page">
      <FailedCaptures queue={inlineTag.failures} scope={() => workspaces.state.activeWorkspaceId ?? ""} label={(name) => name} retry={inlineTag.retry} />
      <header class="organization-header">
        <div>
          <h2>Tags</h2>
          <p class="organization-subtitle">Choose a tag to see its items</p>
        </div>
      </header>
      <Show when={error()}>
        {(message) => (
          <Notice tone="error" onDismiss={() => setError(null)}>
            {message()}
          </Notice>
        )}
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
                          aria-pressed={
                            selectedTag()?._id === tag()._id ? "true" : "false"
                          }
                          onClick={() => {
                            setSelected(identity.key(tag()));
                            setError(null);
                          }}
                        >
                          <span class="tag-pill__hash">#</span>
                          <span class="tag-pill__name">{tag().name}</span>
                          <span class="tag-pill__count">
                            {tag().countIsLimited ? "300+" : tag().itemCount}
                          </span>
                        </button>
                        <Show when={isOwner()}>
                          {tagMenu(tag(), "tag-pill__overflow")}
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
                        if (event.key === "Escape") {
                          event.preventDefault();
                          event.stopPropagation();
                          setEditing(null);
                          setError(null);
                        }
                      }}
                    >
                      <span class="tag-pill__hash">#</span>
                      <input
                        value={name()}
                        maxlength="40"
                        ref={(el) => queueMicrotask(() => el.focus())}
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
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setError(null);
                    inlineTag.onKeyDown(event);
                  }}
                >
                  <span class="tag-pill__hash">#</span>
                  <input
                    ref={inlineTag.inputRef}
                    value={inlineTag.name()}
                    maxlength="40"
                    aria-label="New Tag name"
                    onInput={(event) => {
                      setError(null);
                      inlineTag.setName(event.currentTarget.value);
                    }}
                  />
                </form>
              </Show>
            </Show>
          </div>
          <div class="tag-results">
            <div class="tag-result-heading">
              <div class="tag-result-title">
                <h3>#{selectedTag()?.name ?? "Select a Tag"}</h3>
                <Show when={selectedTag()}>
                  {(tag) => (
                    <Show when={isOwner()}>
                      <span class="tag-heading-menu-wrap">
                        {tagMenu(tag(), "tag-heading-overflow")}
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
              <ItemTable label="Tagged items">
                <For each={taggedItems()} keyed={items.key}>
                  {(item) => (
                    <section
                      data-motion-key={items.key(item())}
                      role="presentation" class="area-family"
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
              </ItemTable>
            </Show>
          </div>
        </div>
      </LoadingRegion>
    </section>
  );
}
