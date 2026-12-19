import { RetainedShow } from "../components/ui";
import { createSignal, For, Show, type Element } from "solid-js";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { createMutation, createQuery, toError } from "../convex";
import { Icon, type IconName } from "../Icon";
import {
  Button,
  Modal,
  Notice,
  LoadingRegion,
  Skeleton,
} from "../components/ui";
import { useItems } from "../features/items/context";
import { useItemPanelRoute } from "../features/items/routing";
import { itemIcon } from "../features/items/types";
import { useWorkspaces } from "../features/workspaces/context";
import "./Lifecycle.css";

type Removal =
  | { kind: "item"; id: Id<"items">; name: string }
  | { kind: "area"; id: Id<"areas">; name: string }
  | { kind: "workspace"; id: Id<"workspaces">; name: string };

export default function Archive() {
  const workspaces = useWorkspaces();
  const canManageArchive = () => workspaces.activeWorkspace()?.role === "owner";
  const items = useItems();
  const panel = useItemPanelRoute();
  const archivedAreas = createQuery(api.areas.listArchived, () => {
    const workspaceId = workspaces.state.activeWorkspaceId;
    return workspaceId ? { workspaceId } : "skip";
  });
  const areaArchiveMutation = createMutation(api.areas.setArchived);
  const areaRemoveMutation = createMutation(api.areas.remove);
  const itemRemoveMutation = createMutation(api.items.remove);
  const workspaceRemoveMutation = createMutation(api.workspaces.remove);
  const [removal, setRemoval] = createSignal<Removal | null>(null);
  const [confirmation, setConfirmation] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);
  const selectedItemImpact = createQuery(api.items.removalImpact, () => {
    const selected = removal();
    return selected?.kind === "item" ? { itemId: selected.id } : "skip";
  });
  const selectedAreaImpact = createQuery(api.areas.removalImpact, () => {
    const selected = removal();
    return selected?.kind === "area" ? { areaId: selected.id } : "skip";
  });
  const selectedWorkspaceImpact = createQuery(
    api.workspaces.removalImpact,
    () => {
      const selected = removal();
      return selected?.kind === "workspace"
        ? { workspaceId: selected.id }
        : "skip";
    },
  );
  const visibleArchivedItems = () => {
    const archivedIds = new Set(items.archivedItems.map((item) => item._id));
    return items.archivedItems.filter(
      (item) => item.parentId === null || !archivedIds.has(item.parentId),
    );
  };
  const openRemoval = (target: Removal) => {
    setRemoval(target);
    setConfirmation("");
    setError(null);
  };
  let retainedImpact = "";
  const affectedText = () => {
    const selected = removal();
    if (!selected) return retainedImpact;
    if (selected?.kind === "item") {
      return (retainedImpact = `${selectedItemImpact()?.itemCount ?? "…"} Item${selectedItemImpact()?.itemCount === 1 ? "" : "s"}`);
    }
    if (selected?.kind === "area") {
      return (retainedImpact = `${selectedAreaImpact()?.itemCount ?? "…"} Items and this Area`);
    }
    return (retainedImpact = `${selectedWorkspaceImpact()?.areaCount ?? "…"} Areas and ${selectedWorkspaceImpact()?.itemCount ?? "…"} Items`);
  };
  const confirmRemoval = async () => {
    const selected = removal();
    if (!selected || deleting()) return;
    setDeleting(true);
    try {
      if (selected.kind === "item") {
        await itemRemoveMutation({
          itemId: selected.id,
          confirmation: confirmation(),
        });
      } else if (selected.kind === "area") {
        await areaRemoveMutation({
          areaId: selected.id,
          confirmation: confirmation(),
        });
      } else {
        await workspaceRemoveMutation({
          workspaceId: selected.id,
          confirmation: confirmation(),
        });
      }
      setRemoval(null);
    } catch (reason) {
      setError(toError(reason).message);
    } finally {
      setDeleting(false);
    }
  };

  const archiveSection = (title: string, count: number, content: Element) => (
    <section class="archive-section">
      <header>
        <h3>{title}</h3>
        <small>{count}</small>
      </header>
      <Show
        when={count > 0}
        fallback={<p class="search-empty">Nothing archived here.</p>}
      >
        {content}
      </Show>
    </section>
  );

  return (
    <section class="lifecycle-page">
      <LoadingRegion
        ready={items.archiveReady() && workspaces.archiveReady()}
        fallback={<Skeleton decorative variant="row" count={4} />}
      >
        <header class="lifecycle-header">
          <h2>Archive</h2>
        </header>
        <Show when={error()}>
          {(message) => <Notice tone="error">{message()}</Notice>}
        </Show>
        <div class="lifecycle-scroll">
          {archiveSection(
            "Items",
            visibleArchivedItems().length,
            <For each={visibleArchivedItems()} keyed={items.key}>
              {(item) => (
                <article
                  data-motion-key={items.key(item())}
                  class="archive-row"
                >
                  <span>
                    <Icon name={itemIcon(item().type)} size={17} />
                  </span>
                  <button
                    type="button"
                    class="archive-row-main"
                    onClick={() => panel.openItem(item()._id, "archived")}
                  >
                    <strong>{item().title}</strong>
                    <span>
                      {item().type ?? "Unsorted"} ·{" "}
                      <Show
                        when={item().parentId === null}
                        fallback={<>Child Item</>}
                      >
                        {
                          items.archivedItems.filter(
                            (child) => child.parentId === item()._id,
                          ).length
                        }{" "}
                        children
                      </Show>
                    </span>
                  </button>
                  <div class="archive-actions">
                    <button
                      type="button"
                      disabled={!canManageArchive()}
                      onClick={() => items.setArchived(item()._id, false)}
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      class="danger"
                      disabled={!canManageArchive()}
                      onClick={() =>
                        openRemoval({
                          kind: "item",
                          id: item()._id,
                          name: item().title,
                        })
                      }
                    >
                      Delete
                    </button>
                  </div>
                </article>
              )}
            </For>,
          )}
          {archiveSection(
            "Areas",
            archivedAreas()?.length ?? 0,
            <For each={archivedAreas() ?? []} keyed={(area) => area._id}>
              {(area) => (
                <article data-motion-key={area()._id} class="archive-row">
                  <span style={{ color: area().color }}>
                    <Icon name={area().icon as IconName} size={17} />
                  </span>
                  <div class="archive-row-main">
                    <strong>{area().name}</strong>
                    <span>Area and its assigned Items</span>
                  </div>
                  <div class="archive-actions">
                    <button
                      type="button"
                      disabled={!canManageArchive()}
                      onClick={() =>
                        areaArchiveMutation({
                          areaId: area()._id,
                          archived: false,
                        })
                      }
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      class="danger"
                      disabled={!canManageArchive()}
                      onClick={() =>
                        openRemoval({
                          kind: "area",
                          id: area()._id,
                          name: area().name,
                        })
                      }
                    >
                      Delete
                    </button>
                  </div>
                </article>
              )}
            </For>,
          )}
          {archiveSection(
            "Workspaces",
            workspaces.archivedWorkspaces().length,
            <For
              each={workspaces.archivedWorkspaces()}
              keyed={(workspace) => workspace._id}
            >
              {(workspace) => (
                <article data-motion-key={workspace()._id} class="archive-row">
                  <span>
                    <Icon name="folder" size={17} />
                  </span>
                  <div class="archive-row-main">
                    <strong>{workspace().name}</strong>
                    <span>Workspace and all contained data</span>
                  </div>
                  <div class="archive-actions">
                    <button
                      type="button"
                      onClick={() =>
                        workspaces.restoreWorkspace(workspace()._id)
                      }
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      class="danger"
                      onClick={() =>
                        openRemoval({
                          kind: "workspace",
                          id: workspace()._id,
                          name: workspace().name,
                        })
                      }
                    >
                      Delete
                    </button>
                  </div>
                </article>
              )}
            </For>,
          )}
        </div>
        <RetainedShow when={removal()}>
          {(selected) => (
            <Modal
              alert
              open={true}
              onOpenChange={(open) => {
                if (!open) setRemoval(null);
              }}
              title={`Permanently delete ${selected().name}?`}
              description={
                <>
                  This permanently removes {affectedText()}. This cannot be
                  undone. Type <code>{selected().name}</code> to continue.
                </>
              }
            >
              <input
                class="ui-input"
                value={confirmation()}
                aria-label="Type name to confirm"
                onInput={(event) => setConfirmation(event.currentTarget.value)}
              />
              <div class="ui-dialog__footer">
                <Button variant="secondary" onClick={() => setRemoval(null)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  disabled={deleting() || confirmation() !== selected().name}
                  onClick={() => void confirmRemoval()}
                >
                  {deleting() ? "Deleting…" : "Delete permanently"}
                </Button>
              </div>
            </Modal>
          )}
        </RetainedShow>
      </LoadingRegion>
    </section>
  );
}
