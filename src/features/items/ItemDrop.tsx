import { createSignal, For, Show } from "solid-js";
import { useLocation } from "@solidjs/router";
import { useWorkspaces } from "../workspaces/context";
import { useItems } from "./context";
import { useItemPanelRoute } from "./routing";
import { itemInput } from "./board";

export function useItemDrop() {
  const items = useItems();
  const workspace = useWorkspaces();
  const panel = useItemPanelRoute();
  const location = useLocation();
  const [source, setSource] = createSignal("");
  const [failure, setFailure] = createSignal("");
  let highlighted: HTMLElement | undefined;
  const highlight = (next?: HTMLElement) => {
    if (highlighted === next) return;
    highlighted?.classList.remove("item-drop-active");
    next?.classList.add("item-drop-active");
    highlighted = next;
  };
  const clear = () => {
    highlight();
    setSource("");
  };
  const current = (id = source()) => {
    if (!id) return;
    const item = items.itemById(id);
    const active = workspace.activeWorkspace();
    return item &&
      !item.archived &&
      !item.parentId &&
      active &&
      !active.shared &&
      item.workspaceId === active.id
      ? item
      : undefined;
  };
  const start = (event: DragEvent) => {
    const id = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-drag-item]",
    )?.dataset.dragItem;
    if (!id) return;
    if (!current(id) || id.startsWith("temp-")) {
      event.preventDefault();
      clear();
      return;
    }
    setSource(id);
    setFailure("");
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("application/x-lifeos-item", id);
    }
  };
  const target = (event: DragEvent) => {
    const item = current();
    if (!item) return;
    const node = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-drop-area]",
    );
    const id = node?.dataset.dropArea;
    if (!id || id.startsWith("temp-") || id === (item.areaId ?? "inbox"))
      return;
    if (
      id === "inbox" ||
      items.areas().some((area) => area._id === id && !area.archived)
    )
      return node;
  };
  const over = (event: DragEvent) => {
    const node = target(event);
    highlight(node);
    if (!node) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  };
  const drop = async (event: DragEvent) => {
    const item = current();
    const id = target(event)?.dataset.dropArea;
    clear();
    if (
      !item ||
      !id ||
      event.dataTransfer?.getData("application/x-lifeos-item") !== item._id
    )
      return;
    event.preventDefault();
    const areaId = items.areas().find((area) => area._id === id)?._id ?? null;
    if (!item.type && areaId) {
      panel.update({ item: item._id, mode: "edit", area: areaId });
      return;
    }
    const ok = await items.updateItem(item._id, {
      ...itemInput(item),
      areaId,
    });
    if (!ok) setFailure(items.error() ?? "Could not move this item.");
  };
  function Targets() {
    return (
      <>
        <Show
          when={
            current() &&
            (current()?.areaId ||
              !["/app", "/app/areas"].includes(location.pathname))
          }
        >
          <aside class="item-destinations">
            <strong>
              {current() && items.childrenOf(current()!._id).length
                ? "Move family to"
                : "Move to"}
            </strong>
            <Show when={current()?.areaId}>
              <div data-drop-area="inbox">Inbox</div>
            </Show>
            <For
              each={items
                .areas()
                .filter(
                  (area) =>
                    !area.archived &&
                    area._id !== current()?.areaId &&
                    !area._id.startsWith("temp-"),
                )}
            >
              {(area) => <div data-drop-area={area._id}>{area.name}</div>}
            </For>
          </aside>
        </Show>
        <Show when={failure()}>
          <div class="item-destinations" role="alert">
            {failure()} <button onClick={() => setFailure("")}>Dismiss</button>
          </div>
        </Show>
      </>
    );
  }
  return { start, over, drop, clear, Targets };
}
