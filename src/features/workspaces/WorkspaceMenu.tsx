import * as Popover from "@kobalte/core/popover";
import { For, Show, createSignal } from "solid-js";
import { api } from "../../../convex/_generated/api";
import { Icon } from "../../Icon";
import Avatar from "../../Avatar";
import { createQuery } from "../../convex";
import { createMotionRef } from "../../components/ui/motion/ref";
import { Button, Notice } from "../../components/ui";
import { useWorkspaces } from "./context";
import "./WorkspaceMenu.css";

export function WorkspaceMenu() {
  const model = useWorkspaces();
  const profile = createQuery(api.profiles.current, {}, {});
  const [open, setOpen] = createSignal(false);
  const motionRef = createMotionRef();
  const [mode, setMode] = createSignal<"new" | "rename" | null>(null);
  const close = () => {
    setOpen(false);
    setMode(null);
  };
  const archiveReason = () => {
    if (model.activeWorkspace()?.role !== "owner")
      return "Only the owner can rename or archive this workspace.";
    if (
      !model.activeWorkspace()?.shared &&
      model.state.workspaces.filter(
        (row) => !row.shared && row.role === "owner",
      ).length <= 1
    )
      return "Keep at least one personal workspace.";
  };

  const submitCreate = (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const name = new FormData(form).get("workspaceName")?.toString() ?? "";
    model.createWorkspace(name, new FormData(form).get("shared") === "on");
    form.reset();
    setMode(null);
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
    setMode(null);
  };

  return (
    <div class="workspace-menu">
      <Popover.Root
        placement="top-start"
        gutter={10}
        open={open()}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
      >
        <Popover.Trigger
          class="workspace-trigger"
          aria-label={
            profile()?.isAnonymous
              ? "Account and Workspaces"
              : `@${profile()?.username ?? "Account"}`
          }
        >
          <Avatar
            size={40}
            fallback={
              profile()?.isAnonymous
                ? "G"
                : (profile()?.username ?? "Account").slice(0, 2).toUpperCase()
            }
          />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            ref={motionRef}
            class="workspace-popover"
            aria-label="Workspaces"
          >
            <header>
              <div>
                <span>Account</span>
                <strong>
                  {profile()?.isAnonymous
                    ? "Guest"
                    : `@${profile()?.username ?? "Account"}`}
                </strong>
              </div>
              <button type="button" aria-label="Close" onClick={close}>
                <Icon name="close" size={17} />
              </button>
            </header>

            <Show when={profile()?.isAnonymous}>
              <p class="workspace-help">
                Create an account to keep this guest workspace across devices.
              </p>
            </Show>
            <div class="workspace-list">
              <For each={model.state.workspaces} keyed={model.key}>
                {(workspace) => (
                  <button
                    type="button"
                    data-motion-key={model.key(workspace())}
                    disabled={workspace().id.startsWith("temp-")}
                    class={{
                      selected:
                        workspace().id === model.state.activeWorkspaceId,
                    }}
                    aria-current={
                      workspace().id === model.state.activeWorkspaceId
                        ? "true"
                        : undefined
                    }
                    onClick={async () => {
                      if (await model.selectWorkspace(workspace().id)) close();
                    }}
                  >
                    <strong>{workspace().name}</strong>
                    <Show when={workspace().shared}>
                      <small>Shared</small>
                    </Show>
                    <Show
                      when={workspace().id === model.state.activeWorkspaceId}
                    >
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

            <Show when={mode() === "new"}>
              <form class="workspace-form" onSubmit={submitCreate}>
                <input
                  name="workspaceName"
                  aria-label="Workspace name"
                  placeholder="Workspace name"
                  maxlength="80"
                  autofocus
                  required
                />
                <Button variant="primary" size="compact" type="submit">
                  Create
                </Button>
                <Show when={profile() && !profile()?.isAnonymous}>
                  <label class="workspace-shared-option">
                    <input type="checkbox" name="shared" /> Shared Workspace
                  </label>
                </Show>
              </form>
            </Show>

            <Show when={mode() === "rename" && model.activeWorkspace()}>
              <form class="workspace-form" onSubmit={submitRename}>
                <input
                  name="workspaceName"
                  aria-label="New Workspace name"
                  value={model.activeWorkspace()?.name}
                  maxlength="80"
                  autofocus
                  required
                />
                <Button variant="primary" size="compact" type="submit">
                  Save
                </Button>
              </form>
            </Show>

            <footer>
              <Show when={profile()?.isAnonymous}>
                <a href="/app/login" onClick={close}>
                  <Icon name="user" size={16} />
                  Sign in or join
                </a>
              </Show>
              <button
                type="button"
                onClick={() => setMode(mode() === "new" ? null : "new")}
              >
                <Icon name="plus" size={16} />
                New workspace
              </button>
              <button
                type="button"
                disabled={model.activeWorkspace()?.role !== "owner"}
                onClick={() => setMode(mode() === "rename" ? null : "rename")}
              >
                <Icon name="edit" size={16} />
                Rename
              </button>
              <button
                type="button"
                class="danger"
                disabled={!!archiveReason()}
                onClick={() => {
                  const workspace = model.activeWorkspace();
                  if (
                    workspace &&
                    window.confirm(
                      `Archive “${workspace.name}”? You can restore it from Archived.`,
                    )
                  )
                    model.archiveWorkspace(workspace.id);
                }}
              >
                <Icon name="archive" size={16} />
                Archive
              </button>
            </footer>
            <Show when={archiveReason()}>
              {(reason) => <p class="workspace-help">{reason()}</p>}
            </Show>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
