import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  flush,
  onSettled,
} from "solid-js";
import { useNavigate } from "@solidjs/router";
import { api } from "../../../convex/_generated/api";
import { Icon } from "../../Icon";
import { Notice, LoadingRegion, Skeleton } from "../../components/ui";
import { createConnectionState, createQuery } from "../../convex";
import { useWorkspaces } from "../workspaces/context";
import { useItems, type ItemView } from "./context";
import { useItemPanelRoute } from "./routing";
import { itemInput } from "./board";
import { itemIcon } from "./types";
import { SidePanel } from "../../components/ui/SidePanel";
import { InboxCapture } from "./InboxCapture";
import {
  createFailedCaptures,
  FailedCaptures,
} from "../../components/ui/failedCaptures";

export function InboxPanel(props: {
  hostRef: (el: HTMLDivElement) => void;
  open: boolean;
  docked: boolean;
  onClose: (returnFocus?: boolean) => void;
}) {
  const items = useItems();
  const workspaces = useWorkspaces();
  const navigate = useNavigate();
  const panel = useItemPanelRoute();
  const connection = createConnectionState();
  const [title, setTitle] = createSignal("");
  const [opening, setOpening] = createSignal(false);
  const [openError, setOpenError] = createSignal("");
  const [dragging, setDragging] = createSignal(false);
  const preferenceKey = "life-os-personal-inbox-workspace";
  const [personalId, setPersonalId] = createSignal(
    sessionStorage.getItem(preferenceKey),
  );
  const active = workspaces.activeWorkspace;
  const captureScope = () => destination()?.id ?? "";
  const failedCaptures = createFailedCaptures<string>(captureScope, "inbox");
  const personal = createMemo(() =>
    workspaces.state.workspaces.filter(
      (workspace) =>
        !workspace.shared &&
        workspace.role === "owner" &&
        !workspace.id.startsWith("temp-"),
    ),
  );
  const destination = createMemo(() => {
    const choices = personal();
    return (
      choices.find((workspace) => workspace.id === active()?.id) ??
      choices.find((workspace) => workspace.id === personalId()) ??
      choices.reduce<(typeof choices)[number] | undefined>(
        (oldest, workspace) =>
          !oldest || workspace.createdAt < oldest.createdAt
            ? workspace
            : oldest,
        undefined,
      )
    );
  });
  createEffect(captureScope, (current, previous) => {
    if (!previous || current === previous) return;
    if (title().trim()) failedCaptures.add(previous, title().trim());
    setTitle("");
  });
  const inPersonalWorkspace = () =>
    !!destination() && active()?.id === destination()?.id;
  const personalItems = createQuery(
    api.items.list,
    () => {
      const workspaceId = destination()?.id;
      return props.open && workspaceId && !inPersonalWorkspace()
        ? { workspaceId }
        : "skip";
    },
    { initialValue: [] },
  );
  const inboxItems = createMemo(() => {
    const rows = inPersonalWorkspace()
      ? items.inboxItems()
      : (personalItems() ?? []).filter(
          (item) =>
            item.workspaceId === destination()?.id &&
            item.areaId === null &&
            item.parentId === null,
        );

    // Keep the optimistic newest-first order when the subscription catches up.
    return rows.sort((a, b) => b._creationTime - a._creationTime);
  });

  const rememberPersonal = (workspaceId: string) => {
    setPersonalId(workspaceId);
    sessionStorage.setItem(preferenceKey, workspaceId);
  };

  createEffect(
    () => (active()?.shared === false ? active()?.id : undefined),
    (workspaceId) => {
      if (workspaceId && !workspaceId.startsWith("temp-"))
        rememberPersonal(workspaceId);
    },
  );

  const destinations = createMemo(() =>
    items
      .areas()
      .filter(
        (area) =>
          area.workspaceId === active()?.id &&
          !area.archived &&
          !area._id.startsWith("temp-"),
      ),
  );
  const move = async (id: string, target: string) => {
    if (!target || opening() || !inPersonalWorkspace()) return;
    const item = items.itemById(id);
    const area = destinations().find((area) => area._id === target);
    if (
      !item ||
      !area ||
      item.parentId ||
      item.areaId ||
      item.archived ||
      item.workspaceId !== area.workspaceId
    ) {
      setOpenError("Item or Area changed. Choose a destination again.");
      return;
    }
    setOpenError("");
    if (!item.type) {
      props.onClose(false);
      panel.update({ item: item._id, mode: "edit", area: area._id });
      return;
    }
    setOpening(true);
    try {
      await items.updateItem(item._id, {
        ...itemInput(item),
        areaId: area._id,
      });
    } finally {
      setOpening(false);
    }
  };

  const openItem = async (item: ItemView) => {
    if (opening() || item._id.startsWith("temp-")) return;
    setOpenError("");
    if (inPersonalWorkspace()) {
      if (!props.docked) props.onClose(false);
      panel.openItem(item._id);
      return;
    }
    setOpening(true);
    try {
      if (await workspaces.selectWorkspace(item.workspaceId)) {
        if (!props.docked) props.onClose(false);
        navigate(`/app/areas?mode=view&item=${encodeURIComponent(item._id)}`);
      } else {
        setOpenError(workspaces.error() ?? "Couldn’t open this workspace.");
      }
    } finally {
      setOpening(false);
    }
  };
  let captureInput!: HTMLInputElement;

  onSettled(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !panel.search().mode &&
        !panel.search().item &&
        (event.target === captureInput ||
          !(event.target as HTMLElement)?.closest?.(
            "input,textarea,select,[contenteditable=true]",
          )) &&
        props.open &&
        !document.querySelector(
          "dialog[open],.ui-dialog-content,.workspace-popover,.action-menu,.area-popover,:popover-open",
        )
      ) {
        if (event.target === captureInput && title().trim()) {
          setTitle("");
          captureInput?.blur();
        } else props.onClose();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  });

  const capture = async (cleanTitle: string) => {
    const workspaceId = destination()?.id;
    if (!workspaceId) return;
    setTitle("");
    // Commit the cleared field before the async action holds pending writes.
    flush();
    const saved = await items.quickCapture(cleanTitle, workspaceId);
    if (!saved) failedCaptures.add(workspaceId, cleanTitle);
  };

  createEffect(
    () => props.open && !props.docked,
    (modal) => {
      if (modal)
        queueMicrotask(() => captureInput?.focus({ preventScroll: true }));
    },
  );

  return (
    <SidePanel
      side="left"
      id="inbox-panel"
      label="Inbox"
      dropArea="inbox"
      hostRef={props.hostRef}
      open={props.open}
      docked={props.docked}
      dragging={dragging()}
      onCollapse={() => props.onClose()}
      onDismiss={() => props.onClose()}
    >
      <header>
        <div class="inbox-title-row">
          <h2>Inbox</h2>
          <Show when={inboxItems().length}>
            <strong
              class="inbox-count"
              aria-label={`${inboxItems().length} unsorted items`}
            >
              {inboxItems().length}
            </strong>
          </Show>
        </div>
      </header>

      <div class="inbox-capture-row">
        <Show when={active()?.shared && destination()}>
          {(workspace) => (
            <Show
              when={personal().length > 1}
              fallback={
                <p class="inbox-destination">
                  Private Inbox · {workspace().name}
                </p>
              }
            >
              <label class="inbox-destination">
                Private Inbox
                <select
                  value={workspace().id}
                  onChange={(event) =>
                    rememberPersonal(event.currentTarget.value)
                  }
                >
                  <For each={personal()} keyed={(entry) => entry.id}>
                    {(entry) => (
                      <option value={entry().id}>{entry().name}</option>
                    )}
                  </For>
                </select>
              </label>
            </Show>
          )}
        </Show>
        <InboxCapture
          id="quick-capture"
          inputRef={(element) => {
            captureInput = element;
          }}
          value={title()}
          onInput={setTitle}
          onCapture={capture}
        />
      </div>

      <FailedCaptures
        queue={failedCaptures}
        scope={captureScope}
        label={(value) => value}
        retry={(value) =>
          items.quickCapture(value, captureScope() as ItemView["workspaceId"])
        }
      />

      <Show
        when={
          connection().hasEverConnected && !connection().isWebSocketConnected
        }
      >
        <Notice tone="warning" class="inbox-notice">
          Reconnecting. Your list is still available.
        </Notice>
      </Show>

      <Show when={openError() || items.error()}>
        {(message) => (
          <Notice
            class="inbox-notice"
            tone="error"
            onDismiss={() => {
              setOpenError("");
              items.clearError();
            }}
          >
            {message()}
          </Notice>
        )}
      </Show>

      <LoadingRegion
        ready={inPersonalWorkspace() ? items.ready() : personalItems.ready()}
        fallback={<Skeleton decorative variant="row" count={3} />}
      >
        <div class="inbox-list">
          <For each={inboxItems()} keyed={items.key}>
            {(item) => (
              <div class="inbox-entry" data-motion-key={items.key(item())}>
                <button
                  type="button"
                  class="inbox-item"
                  data-drag-item={item()._id}
                  disabled={opening() || item()._id.startsWith("temp-")}
                  draggable={
                    inPersonalWorkspace() && !item()._id.startsWith("temp-")
                      ? "true"
                      : "false"
                  }
                  title={
                    inPersonalWorkspace()
                      ? undefined
                      : `Open in ${destination()?.name ?? "personal workspace"}`
                  }
                  onDragStart={(event) => {
                    if (!inPersonalWorkspace()) {
                      event.preventDefault();
                      return;
                    }
                    setDragging(true);
                  }}
                  onDragEnd={() => setDragging(false)}
                  onClick={() => void openItem(item())}
                >
                  <span>
                    <Icon name={itemIcon(item().type)} size={17} />
                  </span>
                  <div>
                    <strong>{item().title}</strong>
                    <small>
                      {item().type
                        ? `${item().type} · ready to organize`
                        : "Unsorted · choose a type when ready"}
                    </small>
                  </div>
                  <Show
                    when={
                      props.docked ||
                      !inPersonalWorkspace() ||
                      !destinations().length
                    }
                  >
                    <Icon name="chevronRight" size={16} />
                  </Show>
                </button>
                <Show
                  when={
                    !props.docked &&
                    inPersonalWorkspace() &&
                    destinations().length > 0
                  }
                >
                  <label class="inbox-move">
                    <Icon name="folder" size={18} /> Move
                    <select
                      aria-label={"Move " + item().title + " to Area"}
                      disabled={opening() || item()._id.startsWith("temp-")}
                      onChange={(e) => {
                        const target = e.currentTarget.value;
                        e.currentTarget.value = "";
                        void move(item()._id, target);
                      }}
                    >
                      <option value="" disabled selected>
                        Choose an Area
                      </option>
                      <For each={destinations()}>
                        {(area) => (
                          <option value={area._id}>{area.name}</option>
                        )}
                      </For>
                    </select>
                  </label>
                </Show>
              </div>
            )}
          </For>
        </div>
      </LoadingRegion>
      <Show when={items.profile()?.isAnonymous && inboxItems().length >= 3}>
        <div class="inbox-account-prompt">
          <span>
            <Icon name="sparkle" size={17} />
          </span>
          <div>
            <strong>Keep your space yours</strong>
            <p>
              You can continue now. Sign in later to make this space permanent.
            </p>
          </div>
          <a href="/app/login">Log in</a>
        </div>
      </Show>
    </SidePanel>
  );
}
