import {
  createEffect,
  createSignal,
  For,
  Errored,
  Loading,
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
import { SearchPanel } from "./features/items/SearchPanel";
import { useItemPanelRoute } from "./features/items/routing";
import {
  LoadingRegion,
  Skeleton,
  PendingRegion,
  Notice,
} from "./components/ui";
import { mountMotionEnvironment } from "./components/ui/motion/engine";
import { attachMotionSurface } from "./components/ui/motion/list";
import { createPresence } from "./components/ui/motion/presence";
import { useItems } from "./features/items/context";
import { useWorkspaces } from "./features/workspaces/context";
import { AuthProvider } from "./auth/context";

const navItems = [
  { id: "areas", label: "Areas", icon: "grid" },
  { id: "agenda", label: "Agenda", icon: "calendar" },
  { id: "tags", label: "Tags", icon: "tag" },
] as const;

function App(props: RouteSectionProps) {
  return (
    <AuthProvider>
      <Loading fallback={<PendingRegion variant="panel" count={1} />}>
        <Errored
          fallback={(reason) => (
            <Notice tone="error">{String(reason())}</Notice>
          )}
        >
          <WorkspaceProvider>
            <ItemProvider>
              <AppShell>{props.children}</AppShell>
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
  const [desktopShell, setDesktopShell] = createSignal(desktopMedia.matches);
  const desktopInboxOpen =
    desktopMedia.matches &&
    localStorage.getItem("life-os-inbox-collapsed") !== "true";
  const [inboxOpen, toggleInbox] = createSignal(desktopInboxOpen);
  const [searchOpen, setSearchOpen] = createSignal(false);
  const location = useLocation();
  const itemPanel = useItemPanelRoute();
  const items = useItems(),
    workspaces = useWorkspaces();
  const inboxPresence = createPresence(inboxOpen, -1);
  const [inspectorPresent, setInspectorPresent] = createSignal(false);
  let main!: HTMLElement;
  let inboxHost!: HTMLDivElement;
  const inspectorOpen = () => !!location.query.mode;
  const navActive = (id: (typeof navItems)[number]["id"]) =>
    id === "areas"
      ? location.pathname.startsWith("/app/areas")
      : location.pathname === `/app/${id}`;
  const closeInbox = (returnFocus = true) => {
    toggleInbox(false);
    if (returnFocus) {
      queueMicrotask(() =>
        document
          .querySelector<HTMLButtonElement>('button[aria-label="Inbox"]')
          ?.focus(),
      );
    }
  };
  const closeSearch = () => {
    setSearchOpen(false);
  };
  const openSearch = () => {
    if (window.matchMedia("(max-width: 680px)").matches) closeInbox(false);
    setSearchOpen(true);
  };
  const toggleInboxPanel = () => {
    const open = !inboxOpen();
    if (
      open &&
      inspectorOpen() &&
      window.matchMedia("(max-width: 680px)").matches
    ) {
      itemPanel.close();
    }
    toggleInbox(open);
  };
  const closeInboxForNavigation = () => {
    if (!desktopShell()) closeInbox(false);
  };

  createEffect(
    () => ({
      open: inboxOpen(),
      desktop: desktopShell(),
    }),
    ({ open, desktop }) => {
      if (desktop) {
        localStorage.setItem("life-os-inbox-collapsed", String(!open));
      }
    },
  );

  onSettled(() => {
    const disposeEnvironment = mountMotionEnvironment();
    const disposeLists = attachMotionSurface(main);
    const disposeInbox = attachMotionSurface(inboxHost);
    const openInbox = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
      }
      if (event.key === "Escape" && searchOpen()) closeSearch();
    };
    window.addEventListener("keydown", openInbox);
    const updateShellMode = (event: MediaQueryListEvent) =>
      setDesktopShell(event.matches);
    desktopMedia.addEventListener("change", updateShellMode);
    return () => {
      disposeEnvironment();
      disposeLists();
      disposeInbox();
      window.removeEventListener("keydown", openInbox);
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
        class={{
          "inbox-open": inboxPresence.present(),
          "inspector-open": inspectorPresent(),
        }}
      >
        <drag.Targets />
        <aside class="sidebar">
          <span />
          <nav class="nav-items">
            <button
              class={["nav-button", { active: inboxOpen() }]}
              aria-label="Inbox"
              data-drop-area="inbox"
              aria-expanded={inboxOpen() ? "true" : "false"}
              title="Inbox"
              onClick={toggleInboxPanel}
            >
              <Icon name="inbox" size={22} />
            </button>
            <hr class="nav-sep" />
            <For each={navItems}>
              {(item) => (
                <a
                  class={[`nav-button${navActive(item.id) ? " active" : ""}`]}
                  aria-label={item.label}
                  title={item.label}
                  href={`/app/${item.id}`}
                  onClick={closeInboxForNavigation}
                >
                  <Icon name={item.icon} size={22} />
                </a>
              )}
            </For>
          </nav>
          <WorkspaceMenu />
        </aside>
        <div
          ref={(el) => {
            inboxHost = el;
            inboxPresence.ref(el);
          }}
          data-drop-area="inbox"
          class={["inbox-host", { open: inboxPresence.present() }]}
          inert={!inboxOpen()}
        >
          <InboxPanel
            open={inboxOpen()}
            docked={desktopShell()}
            onClose={closeInbox}
          />
        </div>
        <main class="main" ref={main}>
          <Errored
            fallback={(reason) => (
              <Notice tone="error">{String(reason())}</Notice>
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
        <ItemInspector
          docked={desktopShell()}
          onPresenceChange={setInspectorPresent}
        />
        <div id="area-inspector-host" class="area-inspector-host" />
        <SearchPanel open={searchOpen()} onClose={closeSearch} />
      </div>
    </>
  );
}

export default App;
