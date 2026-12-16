import { For, Show, createSignal, onSettled } from "solid-js";
import { api } from "../../../convex/_generated/api";
import { Icon } from "../../Icon";
import Avatar from "../../Avatar";
import { createQuery } from "../../convex";
import { createPresence } from "../../components/ui/motion/presence";
import { createMotionRef } from "../../components/ui/motion/ref";
import { Notice } from "../../components/ui";
import { useWorkspaces } from "./context";
import "./WorkspaceMenu.css";

export function WorkspaceMenu() {
  const model = useWorkspaces();
  const profile = createQuery(api.profiles.current, {}, {});
  const [open, setOpen] = createSignal(false);
  const presence = createPresence(open, -1);
  const motionRef = createMotionRef();
  let trigger!: HTMLButtonElement;
  const close = () => {
    setOpen(false);
    trigger?.focus();
  };
  onSettled(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open()) {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  });
  const [creating, setCreating] = createSignal(false);
  const [renaming, setRenaming] = createSignal(false);

  const submitCreate = (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const name = new FormData(form).get("workspaceName")?.toString() ?? "";
    model.createWorkspace(name, new FormData(form).get("shared") === "on");
    form.reset();
    setCreating(false);
  };

  const submitRename = (event: SubmitEvent) => {
    event.preventDefault();
    const workspace = model.activeWorkspace();
    if (!workspace) return;
    const name =
      new FormData(event.currentTarget as HTMLFormElement)
        .get("workspaceName")
        ?.toString() ?? "";
    model.renameWorkspace(workspace.id, name);
    setRenaming(false);
  };

  return (
    <div class="workspace-menu">
      <button
        type="button"
        class="workspace-trigger"
        ref={trigger}
        aria-label={
          profile()?.isAnonymous
            ? "Account and Workspaces"
            : `@${profile()?.username ?? "Account"}`
        }
        aria-expanded={open() ? "true" : "false"}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar
          size={40}
          fallback={(
            profile()?.username ??
            model.activeWorkspace()?.name ??
            "Life"
          )
            .slice(0, 2)
            .toUpperCase()}
        />
      </button>
      <Show when={presence.present()}>
        <button
          inert={!open()}
          aria-hidden={open() ? undefined : "true"}
          class="workspace-menu-backdrop"
          aria-label="Close Workspace menu"
          onClick={close}
        />
        <section
          ref={(el) => {
            presence.ref(el);
            motionRef(el);
          }}
          inert={!open()}
          aria-hidden={open() ? undefined : "true"}
          class="workspace-popover"
          aria-label="Workspaces"
        >
          <header>
            <div>
              <span>Account</span>
              <strong>
                {profile()?.isAnonymous
                  ? "Anonymous"
                  : `@${profile()?.username ?? "Account"}`}
              </strong>
            </div>
            <button type="button" aria-label="Close" onClick={close}>
              <Icon name="close" size={17} />
            </button>
          </header>

          <div class="workspace-list">
            <For each={model.state.workspaces} keyed={model.key}>
              {(workspace) => (
                <button
                  type="button"
                  data-motion-key={model.key(workspace())}
                  disabled={workspace().id.startsWith("temp-")}
                  class={{
                    selected: workspace().id === model.state.activeWorkspaceId,
                  }}
                  onClick={() => model.selectWorkspace(workspace().id)}
                >
                  <strong>{workspace().name}</strong>
                  <Show when={workspace().shared}>
                    <small>Shared</small>
                  </Show>
                  <Show when={workspace().id === model.state.activeWorkspaceId}>
                    <small>Active</small>
                  </Show>
                </button>
              )}
            </For>
          </div>

          <div class="workspace-nav-rows">
            <a href="/app/collaboration" onClick={close}>
              <Icon name="users" size={16} />
              Manage Workspaces
            </a>
            <a href="/app/archive" onClick={close}>
              <Icon name="archive" size={16} />
              Archived
            </a>
          </div>

          <Show when={model.error()}>
            {(message) => <Notice tone="error">{message()}</Notice>}
          </Show>

          <Show when={creating()}>
            <form class="workspace-form" onSubmit={submitCreate}>
              <input
                name="workspaceName"
                aria-label="Workspace name"
                placeholder="Workspace name"
                maxlength="80"
                autofocus
                required
              />
              <button type="submit">Create</button>
              <Show when={profile() && !profile()?.isAnonymous}>
                <label class="workspace-shared-option">
                  <input type="checkbox" name="shared" /> Shared Workspace
                </label>
              </Show>
            </form>
          </Show>

          <Show when={renaming() && model.activeWorkspace()}>
            <form class="workspace-form" onSubmit={submitRename}>
              <input
                name="workspaceName"
                aria-label="New Workspace name"
                value={model.activeWorkspace()?.name}
                maxlength="80"
                autofocus
                required
              />
              <button type="submit">Save</button>
            </form>
          </Show>

          <footer>
            <Show when={profile()?.isAnonymous}>
              <a href="/app/login" onClick={close}>
                <Icon name="user" size={16} />
                Log in
              </a>
            </Show>
            <button
              type="button"
              onClick={() => setCreating((value) => !value)}
            >
              <Icon name="plus" size={16} />
              New
            </button>
            <button
              type="button"
              disabled={model.activeWorkspace()?.role !== "owner"}
              onClick={() => setRenaming((value) => !value)}
            >
              <Icon name="edit" size={16} />
              Rename
            </button>
            <button
              type="button"
              class="danger"
              disabled={
                model.activeWorkspace()?.role !== "owner" ||
                (!model.activeWorkspace()?.shared &&
                  model.state.workspaces.filter(
                    (row) => !row.shared && row.role === "owner",
                  ).length <= 1)
              }
              onClick={() => {
                const workspace = model.activeWorkspace();
                if (workspace) model.archiveWorkspace(workspace.id);
              }}
            >
              <Icon name="archive" size={16} />
              Archive
            </button>
          </footer>
        </section>
      </Show>
    </div>
  );
}
