import {
  createSignal,
  For,
  Errored,
  Loading,
  Show,
  onSettled,
  type ParentProps,
} from "solid-js";
import "./App.css";
import { Icon } from "./Icon.tsx";
import { useLocation, type RouteSectionProps } from "@solidjs/router";
import { WorkspaceProvider } from "./features/workspaces/context";
import { WorkspaceMenu } from "./features/workspaces/WorkspaceMenu";
import { ItemProvider } from "./features/items/context";
import { InboxPanel } from "./features/items/InboxPanel";
import { useItemDrop } from "./features/items/ItemDrop";
import { ItemInspector } from "./features/items/ItemInspector";
import {
  InspectorCollapsed,
  useItemPanelRoute,
} from "./features/items/routing";
import {
  LoadingRegion,
  Modal,
  Skeleton,
  PendingRegion,
  Notice,
} from "./components/ui";
import { mountMotionEnvironment } from "./components/ui/motion/engine";
import { attachMotionSurface } from "./components/ui/motion/list";
import { useItems } from "./features/items/context";
import { useWorkspaces } from "./features/workspaces/context";
import { AuthProvider } from "./auth/context";

const navItems = [
  { id: "areas", label: "Areas", icon: "grid" },
  { id: "agenda", label: "Agenda", icon: "calendar" },
  { id: "tags", label: "Tags", icon: "tag" },
] as const;

function App(props: RouteSectionProps) {
  const collapsed = createSignal(false);
  return (
    <AuthProvider>
      <Loading fallback={<PendingRegion variant="panel" count={1} />}>
        <Errored
          fallback={() => (
            <Notice tone="error">
              Could not load this view. Check your connection and try again.
            </Notice>
          )}
        >
          <WorkspaceProvider>
            <ItemProvider>
              <InspectorCollapsed value={collapsed}>
                <AppShell>{props.children}</AppShell>
              </InspectorCollapsed>
            </ItemProvider>
          </WorkspaceProvider>
        </Errored>
      </Loading>
    </AuthProvider>
  );
}

function AppShell(props: ParentProps) {
  const drag = useItemDrop();
  const desktopMedia = window.matchMedia("(min-width: 681px)");
  const inspectorMedia = window.matchMedia("(min-width: 1060px)");
  const [canDockInspector, setCanDockInspector] = createSignal(
    inspectorMedia.matches,
  );
  const [desktopShell, setDesktopShell] = createSignal(desktopMedia.matches);
  const [desktopInbox, setDesktopInbox] = createSignal(
    localStorage.getItem("life-os-inbox-collapsed") !== "true",
  );
  const [mobileInbox, setMobileInbox] = createSignal(false);
  const inboxOpen = () => (desktopShell() ? desktopInbox() : mobileInbox());
  const toggleInbox = (open: boolean) => {
    if (!desktopShell()) return setMobileInbox(open);
    setDesktopInbox(open);
    localStorage.setItem("life-os-inbox-collapsed", String(!open));
  };
  const [helpOpen, setHelpOpen] = createSignal(false);
  const location = useLocation();
  const itemPanel = useItemPanelRoute();
  const items = useItems(),
    workspaces = useWorkspaces();
  let main!: HTMLElement;
  let inboxHost!: HTMLDivElement;
  let inboxTrigger!: HTMLButtonElement;
  const inspectorOpen = () => !!location.query.mode;
  const navActive = (id: (typeof navItems)[number]["id"]) =>
    id === "areas"
      ? location.pathname.startsWith("/app/areas")
      : location.pathname === `/app/${id}`;
  const closeInbox = (returnFocus = true) => {
    toggleInbox(false);
    if (returnFocus) {
      queueMicrotask(() => inboxTrigger.focus());
    }
  };
  const toggleInboxPanel = () => {
    const open = !inboxOpen();
    if (open && inspectorOpen() && !desktopShell()) {
      itemPanel.close();
    }
    toggleInbox(open);
  };
  const closeInboxForNavigation = () => {
    if (!desktopShell()) closeInbox(false);
  };

  onSettled(() => {
    const disposeEnvironment = mountMotionEnvironment();
    const disposeLists = attachMotionSurface(main);
    const disposeInbox = attachMotionSurface(inboxHost);
    const shortcuts = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing) return;
      if (
        event.key !== "?" ||
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], :popover-open',
        )
      )
        return;
      if (
        desktopShell() &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !(event.target as HTMLElement)?.closest?.(
          "input,textarea,select,[contenteditable=true]",
        )
      ) {
        event.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener("keydown", shortcuts);
    const updateShellMode = (event: MediaQueryListEvent) => {
      setMobileInbox(false);
      setHelpOpen(false);
      setDesktopShell(event.matches);
    };
    const updateInspector = () => setCanDockInspector(inspectorMedia.matches);
    inspectorMedia.addEventListener("change", updateInspector);
    desktopMedia.addEventListener("change", updateShellMode);
    return () => {
      disposeEnvironment();
      disposeLists();
      disposeInbox();
      window.removeEventListener("keydown", shortcuts);
      inspectorMedia.removeEventListener("change", updateInspector);
      desktopMedia.removeEventListener("change", updateShellMode);
    };
  });

  return (
    <>
      <div
        id="app"
        onDragStart={drag.start}
        onDragOver={drag.over}
        onDragEnd={drag.clear}
        onDrop={drag.drop}
      >
        <drag.Targets />
        <aside class="sidebar">
          <nav class="nav-items" aria-label="Main">
            <button
              class="nav-button"
              ref={inboxTrigger}
              aria-label="Inbox"
              aria-controls="inbox-panel"
              data-drop-area="inbox"
              aria-expanded={inboxOpen() ? "true" : "false"}
              title={inboxOpen() ? "Collapse Inbox" : "Open Inbox"}
              onClick={toggleInboxPanel}
            >
              <Icon name="inbox" size={22} />
              <span class="nav-caption">Inbox</span>
            </button>
            <hr class="nav-sep" />
            <For each={navItems}>
              {(item) => (
                <a
                  class={[`nav-button${navActive(item.id) ? " active" : ""}`]}
                  aria-current={navActive(item.id) ? "page" : undefined}
                  aria-label={item.label}
                  title={item.label}
                  href={`/app/${item.id}`}
                  onClick={closeInboxForNavigation}
                >
                  <Icon name={item.icon} size={22} />
                  <span class="nav-caption">{item.label}</span>
                </a>
              )}
            </For>
          </nav>
          <WorkspaceMenu />
        </aside>
        <InboxPanel
          hostRef={(el) => (inboxHost = el)}
          open={inboxOpen()}
          docked={desktopShell()}
          onClose={closeInbox}
        />
        <main class="main" ref={main}>
          <Errored
            fallback={() => (
              <Notice tone="error">
                Could not load this view. Check your connection and try again.
              </Notice>
            )}
          >
            <Loading fallback={<PendingRegion />}>
              <LoadingRegion
                ready={workspaces.ready() && items.ready()}
                fallback={<Skeleton decorative variant="row" count={5} />}
              >
                {props.children}
              </LoadingRegion>
            </Loading>
          </Errored>
        </main>
        <ItemInspector docked={canDockInspector()} />
        <Modal
          open={helpOpen()}
          onOpenChange={setHelpOpen}
          title="Keyboard shortcuts"
          showCloseButton
          class="shortcut-help"
        >
          <dl>
            <Show when={canDockInspector()}>
              <dt>Expand or dock item details</dt>
              <dd>
                <kbd>Ctrl / ⌘ O</kbd>
              </dd>
            </Show>
            <dt>Move a focused board task</dt>
            <dd>
              <kbd>Alt ← / →</kbd>
            </dd>
            <dt>Complete a focused board task</dt>
            <dd>
              <kbd>Alt Enter</kbd>
            </dd>
            <dt>Bold or italic in a description</dt>
            <dd>
              <kbd>Ctrl / ⌘ B or I</kbd>
            </dd>
            <dt>Close the current panel or dialog</dt>
            <dd>
              <kbd>Esc</kbd>
            </dd>
          </dl>
        </Modal>
      </div>
    </>
  );
}

export default App;
