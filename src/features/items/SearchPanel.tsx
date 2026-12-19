import { createMemo, createSignal, For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { Icon } from "../../Icon";
import { useItems } from "./context";
import { useItemPanelRoute } from "./routing";
import { itemIcon } from "./types";
import { matchesItem, matchesWords } from "./board";
import { Modal } from "../../components/ui";
import "../../pages/Organization.css";

export function SearchPanel(props: { open: boolean; onClose: () => void }) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const navigate = useNavigate();
  const [input, setInput] = createSignal<string>((previous = "") =>
    props.open ? "" : previous,
  );
  const areaNames = createMemo(
    () => new Map(items.areas().map((area) => [area._id, area.name])),
    { lazy: true },
  );
  const results = createMemo(
    () => {
      const query = input().trim().toLowerCase();
      if (!query) return [];
      const matches = [];
      for (const item of items.activeItems) {
        const area = item.areaId
          ? (areaNames().get(item.areaId) ?? "Inbox")
          : "Inbox";
        if (matchesItem(item, query, area)) matches.push(item);
        if (matches.length === 12) break;
      }
      return matches;
    },
    { lazy: true },
  );
  const open = (itemId: string) => {
    props.onClose();
    panel.openItem(itemId);
  };
  const viewAll = () => {
    const query = input().trim();
    props.onClose();
    void navigate(`/app/search?q=${encodeURIComponent(query)}`);
  };

  return (
    <Modal
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
      title="Search Items"
      hideTitle
      class="search-panel ui-dialog-content--search"
    >
      <div class="search-input-row">
        <Icon name="search" size={19} />
        <input
          id="global-search-input"
          value={input()}
          placeholder="Search titles, notes, types, tags, and Areas…"
          autocomplete="off"
          onInput={(event) => setInput(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") props.onClose();
            if (event.key === "Enter" && input().trim()) viewAll();
          }}
        />
        <button type="button" onClick={props.onClose}>
          Esc
        </button>
      </div>
      <div class="search-results">
        <For
          each={items
            .areas()
            .filter(
              (area) => !area.archived && matchesWords(area.name, input()),
            )
            .slice(0, input().trim() ? 4 : undefined)}
        >
          {(area) => (
            <button
              type="button"
              class="search-result"
              onClick={() => {
                props.onClose();
                void navigate(`/app/areas/${area._id}`);
              }}
            >
              <span>
                <Icon name="folder" size={17} />
              </span>
              <div>
                <strong>{area.name}</strong>
                <small>Open Area</small>
              </div>
              <Icon name="chevronRight" size={16} />
            </button>
          )}
        </For>
        <Show when={input().trim()}>
          <For
            each={items
              .tags()
              .filter((tag) => matchesWords("#" + tag.name, input()))
              .slice(0, 5)}
          >
            {(tag) => (
              <button
                class="search-result"
                type="button"
                onClick={() => {
                  props.onClose();
                  void navigate("/app/tags?tag=" + encodeURIComponent(tag._id));
                }}
              >
                <span>
                  <Icon name="tag" size={17} />
                </span>
                <div>
                  <strong>#{tag.name}</strong>
                  <small>Open Tag</small>
                </div>
                <Icon name="chevronRight" size={16} />
              </button>
            )}
          </For>
        </Show>
        <Show
          when={input().trim()}
          fallback={
            <p class="search-empty">
              Search everything in the current Workspace. Press Enter for all
              results.
            </p>
          }
        >
          <For
            each={results()}
            fallback={<p class="search-empty">No matching Items.</p>}
            keyed={items.key}
          >
            {(item) => (
              <button
                type="button"
                data-motion-key={items.key(item())}
                class="search-result"
                onClick={() => open(item()._id)}
              >
                <span>
                  <Icon name={itemIcon(item().type)} size={17} />
                </span>
                <div>
                  <strong>{item().title}</strong>
                  <small>
                    {item().type ?? "Unsorted"} ·{" "}
                    {items.areas().find((area) => area._id === item().areaId)
                      ?.name ?? "Inbox"}
                    {item().tags.length
                      ? ` · ${item().tags.slice(0, 2).join(", ")}`
                      : ""}
                  </small>
                </div>
                <Icon name="chevronRight" size={16} />
              </button>
            )}
          </For>
        </Show>
      </div>
      <Show when={input().trim()}>
        <footer class="search-panel-footer">
          <button onClick={viewAll}>
            View all results for “{input().trim()}”{" "}
            <Icon name="chevronRight" size={15} />
          </button>
        </footer>
      </Show>
    </Modal>
  );
}
