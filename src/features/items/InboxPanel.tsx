import { For, Show, createEffect, createSignal, onSettled } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { api } from "../../../convex/_generated/api";
import { Icon } from "../../Icon";
import { IconButton, Notice } from "../../components/ui";
import { createConnectionState, createQuery } from "../../convex";
import { useWorkspaces } from "../workspaces/context";
import { useItems, type ItemView } from "./context";
import { useItemPanelRoute } from "./routing";
import { itemIcon } from "./types";
import { trapTabKey } from "./focus";
import "./InboxPanel.css";

export function InboxPanel(props: {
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
  const [capturing, setCapturing] = createSignal(false);
  const [opening, setOpening] = createSignal(false);
  const [openError, setOpenError] = createSignal("");
  const [dragging, setDragging] = createSignal(false);
  const preferenceKey = "life-os-personal-inbox-workspace";
  const [personalId, setPersonalId] = createSignal(
    sessionStorage.getItem(preferenceKey),
  );
  const active = workspaces.activeWorkspace;
  const personal = () =>
    workspaces.state.workspaces.filter(
      (workspace) =>
        !workspace.shared &&
        workspace.role === "owner" &&
        !workspace.id.startsWith("temp-"),
    );
  const destination = () => {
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
  };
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
  const inboxItems = () =>
    inPersonalWorkspace()
      ? items.inboxItems()
      : (personalItems() ?? []).filter(
          (item) =>
            item.workspaceId === destination()?.id &&
            item.areaId === null &&
            item.parentId === null,
        );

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
  let addButton!: HTMLButtonElement;

  const cancelCapture = () => {
    setTitle("");
    setCapturing(false);
    queueMicrotask(() => addButton?.focus());
  };

  onSettled(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        props.open &&
        !document.querySelector("dialog[open]")
      ) {
        if (capturing()) cancelCapture();
        else props.onClose();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  });

  const capture = async (event: SubmitEvent) => {
    event.preventDefault();
    const cleanTitle = title().trim();
    const workspaceId = destination()?.id;
    if (!cleanTitle || !workspaceId) return;
    setTitle("");
    const saved = await items.quickCapture(cleanTitle, workspaceId);
    if (!saved && !title()) setTitle(cleanTitle);
    queueMicrotask(() => captureInput?.focus());
  };

  return (
    <div
      class={["inbox-panel-backdrop", { dragging: dragging() }]}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
    >
      <aside
        class="inbox-panel"
        role={
          props.open ? (props.docked ? "complementary" : "dialog") : undefined
        }
        aria-modal={props.open && !props.docked ? "true" : undefined}
        aria-hidden={props.open ? undefined : "true"}
        inert={!props.open}
        aria-label="Inbox"
        onKeyDown={(event) => {
          if (!props.docked) trapTabKey(event);
        }}
      >
        <header>
          <div>
            <span>
              <Icon name="inbox" size={19} />
            </span>
            <div>
              <small>Quick capture</small>
              <h2>Inbox</h2>
            </div>
          </div>
          <IconButton label="Close Inbox" onClick={() => props.onClose()}>
            <Icon name="close" size={18} />
          </IconButton>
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
          <Show
            when={capturing()}
            fallback={
              <button
                type="button"
                ref={addButton}
                class="inbox-item inbox-add"
                aria-label="Add to Inbox"
                disabled={!destination()}
                onClick={() => setCapturing(true)}
              >
                <span>
                  <Icon name="plus" size={18} />
                </span>
              </button>
            }
          >
            <form
              class="inbox-item inbox-add inbox-add--editing"
              onSubmit={capture}
            >
              <span>
                <Icon name="inbox" size={17} />
              </span>
              <input
                ref={(element) => {
                  captureInput = element;
                  element.focus();
                }}
                value={title()}
                maxlength="200"
                placeholder="What is on your mind?"
                aria-label="Capture without organizing"
                onInput={(event) => setTitle(event.currentTarget.value)}
                onBlur={() => {
                  if (!title().trim()) setCapturing(false);
                }}
              />
              <button
                type="submit"
                class="inbox-add-submit"
                aria-label="Add to Inbox"
                disabled={!destination()}
              >
                <Icon name="plus" size={18} />
              </button>
            </form>
          </Show>
        </div>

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

        <div class="inbox-list-heading">
          <span>Unsorted</span>
          <strong>{inboxItems().length}</strong>
        </div>
        <div class="inbox-list">
          <For each={inboxItems()} keyed={(item) => item._id}>
            {(item) => (
              <button
                type="button"
                class="inbox-item"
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
                  event.dataTransfer?.setData(
                    "application/x-lifeos-item",
                    item()._id,
                  );
                  if (event.dataTransfer)
                    event.dataTransfer.effectAllowed = "move";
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
                <Icon name="chevronRight" size={16} />
              </button>
            )}
          </For>
        </div>

        <Show when={items.profile()?.isAnonymous && inboxItems().length >= 3}>
          <div class="inbox-account-prompt">
            <span>
              <Icon name="sparkle" size={17} />
            </span>
            <div>
              <strong>Keep your space yours</strong>
              <p>
                You can continue now. Sign in later to make this space
                permanent.
              </p>
            </div>
            <a href="/app/login">Log in</a>
          </div>
        </Show>
      </aside>
    </div>
  );
}
