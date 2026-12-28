import { Notice } from "../components/ui/Notice";
import { PendingRegion } from "../components/ui";
import { RetainedShow } from "../components/ui";
import {
  createEffect,
  createSignal,
  Errored,
  For,
  Loading,
  Show,
} from "solid-js";
import { useLocation, useNavigate } from "@solidjs/router";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { createMutation, createQuery, toError } from "../convex";
import { useWorkspaces } from "../features/workspaces/context";
import { useItems } from "../features/items/context";
import {
  Feedback,
  field,
  useOperation,
  WorkspaceDialog,
  WorkspaceEmpty,
} from "../features/collaboration/ui";
import { SharedWorkspace } from "../features/collaboration/SharedWorkspace";
import { Productivity } from "../features/collaboration/Productivity";
import { Icon } from "../Icon";

const route = "/app/collaboration";

export default function Collaboration() {
  const workspaces = useWorkspaces();
  const items = useItems();
  const location = useLocation();
  const navigate = useNavigate();
  const invitations = createQuery(api.collaboration.invitations, {});
  const answer = createMutation(api.collaboration.answerInvitation);
  const create = createMutation(api.workspaces.create);
  const select = createMutation(api.workspaces.select);
  const operations = useOperation();
  const creatingWorkspace = useOperation();
  const [creating, setCreating] = createSignal(false);
  const active = workspaces.activeWorkspace;
  const sharedSpaces = () =>
    workspaces.state.workspaces.filter((space) => space.shared);
  const personalSpaces = () =>
    workspaces.state.workspaces.filter((space) => !space.shared);
  const signedIn = () => !!items.profile() && !items.profile()?.isAnonymous;
  const tools = () => location.query.section === "personal";
  const showWorkspace = () =>
    active()?.shared && location.query.section !== "workspaces";
  const open = (id: Id<"workspaces">, section: "tasks" | "personal") =>
    operations.run(async () => {
      if (active()?.id !== id) await select({ workspaceId: id });
      navigate(`${route}?section=${section}`);
    }, "");

  // Preserve the existing links into assignments and discussions.
  createEffect(
    () => location.query.discussion ?? location.query.task,
    (item) => {
      if (typeof item === "string") {
        navigate(
          `${route}?section=tasks&mode=view&item=${encodeURIComponent(item)}`,
          { replace: true },
        );
      }
    },
  );

  return (
    <section class="collaboration-page">
      <Errored
        fallback={(error) => (
          <Notice >
            {toError(error()).message}
          </Notice>
        )}
      >
        <Loading fallback={<PendingRegion />}>
          <Show
            when={showWorkspace() && active()?.id}
            keyed
            fallback={
              <>
                <header class="space-directory-header">
                  <div>
                    <Show when={tools()}>
                      <a
                        class="space-back"
                        href={`${route}?section=workspaces`}
                      >
                        All workspaces
                      </a>
                    </Show>
                    <h2>{tools() ? "Personal tools" : "Workspaces"}</h2>
                    <p>
                      {tools()
                        ? active()?.name
                        : "Manage your own work or pick a space to work with others."}
                    </p>
                  </div>
                  <Show when={signedIn() && !tools()}>
                    <button
                      type="button"
                      class="primary-action"
                      onClick={() => setCreating(true)}
                    >
                      <Icon name="plus" size={17} /> New shared workspace
                    </button>
                  </Show>
                </header>
                <Feedback operations={operations} />
                <Show
                  when={tools() && !active()?.shared && active()?.id}
                  keyed
                  fallback={
                    <div class="space-directory">
                      <Show when={(invitations()?.length ?? 0) > 0}>
                        <section class="space-surface">
                          <header class="space-section-head">
                            <h3>Invitations</h3>
                          </header>
                          <For
                            each={invitations() ?? []}
                            keyed={(invite) => invite.id}
                          >
                            {(invite) => (
                              <div
                                data-motion-key={invite().id}
                                class="space-directory-row"
                              >
                                <span class="space-tile-icon">
                                  <Icon name="users" size={19} />
                                </span>
                                <span>
                                  <strong>{invite().name}</strong>
                                  <small>
                                    Invited as {invite().role} · expires{" "}
                                    {new Date(
                                      invite().expiresAt,
                                    ).toLocaleDateString()}
                                  </small>
                                </span>
                                <div class="collab-actions">
                                  <button
                                    type="button"
                                    disabled={operations.pending()}
                                    onClick={() =>
                                      void operations.run(
                                        () =>
                                          answer({
                                            inviteId: invite().id,
                                            accept: false,
                                          }),
                                        "Invitation declined",
                                      )
                                    }
                                  >
                                    Decline
                                  </button>
                                  <button
                                    class="primary-action"
                                    type="button"
                                    disabled={
                                      operations.pending() ||
                                      invite().expiresAt <= Date.now()
                                    }
                                    onClick={() =>
                                      void operations.run(async () => {
                                        await answer({
                                          inviteId: invite().id,
                                          accept: true,
                                        });
                                        navigate(`${route}?section=tasks`);
                                      }, "")
                                    }
                                  >
                                    Join workspace
                                  </button>
                                </div>
                              </div>
                            )}
                          </For>
                        </section>
                      </Show>
                      <section class="space-surface">
                        <header class="space-section-head">
                          <h3>Shared workspaces</h3>
                        </header>
                        <For
                          each={sharedSpaces()}
                          keyed={(space) => space.id}
                          fallback={
                            <WorkspaceEmpty
                              icon="users"
                              title="No shared workspaces yet"
                              text="Create a space for a project or join one from an invitation."
                            >
                              <Show when={!signedIn()}>
                                <a
                                  class="primary-action"
                                  href="/app/login?from=workspaces"
                                >
                                  Set up your account{" "}
                                  <Icon name="chevronRight" size={16} />
                                </a>
                              </Show>
                            </WorkspaceEmpty>
                          }
                        >
                          {(space) => (
                            <button
                              data-motion-key={space().id}
                              type="button"
                              class="space-directory-row"
                              disabled={operations.pending()}
                              onClick={() => void open(space().id, "tasks")}
                            >
                              <span class="space-tile-icon">
                                <Icon name="users" size={19} />
                              </span>
                              <span>
                                <strong>{space().name}</strong>
                                <small class="space-capitalize">
                                  {space().role}
                                </small>
                              </span>
                              <Icon name="chevronRight" size={17} />
                            </button>
                          )}
                        </For>
                      </section>
                      <section class="space-surface">
                        <header class="space-section-head">
                          <h3>Personal workspaces</h3>
                        </header>
                        <For
                          each={personalSpaces()}
                          keyed={(space) => space.id}
                        >
                          {(space) => (
                            <button
                              data-motion-key={space().id}
                              type="button"
                              class="space-directory-row"
                              disabled={operations.pending()}
                              onClick={() => void open(space().id, "personal")}
                            >
                              <span class="space-tile-icon personal">
                                <Icon name="user" size={19} />
                              </span>
                              <span>
                                <strong>{space().name}</strong>
                                <small>
                                  Private · goals, routines, and files
                                </small>
                              </span>
                              <Icon name="chevronRight" size={17} />
                            </button>
                          )}
                        </For>
                      </section>
                    </div>
                  }
                >
                  {(workspaceId) => (
                    <Productivity
                      workspaceId={workspaceId}
                      canManage
                      includeFiles
                    />
                  )}
                </Show>
              </>
            }
          >
            {(workspaceId) => (
              <SharedWorkspace
                workspaceId={workspaceId}
                invitationCount={invitations()?.length ?? 0}
                onCreateWorkspace={() => setCreating(true)}
              />
            )}
          </Show>
          <RetainedShow when={creating() && signedIn()}>
            <WorkspaceDialog
              title="Create a shared workspace"
              onClose={() => setCreating(false)}
              pending={creatingWorkspace.pending()}
            >
              <p>Give it a name. You can invite people once it’s open.</p>
              <Feedback operations={creatingWorkspace} />
              <form
                class="space-form"
                onSubmit={creatingWorkspace.submit(async (data) => {
                  await create({
                    name: field(data, "name"),
                    shared: true,
                    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                  });
                  setCreating(false);
                  navigate(`${route}?section=tasks`);
                }, false)}
              >
                <label>
                  Workspace name
                  <input
                    name="name"
                    placeholder="e.g. Design studio"
                    autofocus
                    required
                    maxlength={80}
                  />
                </label>
                <footer>
                  <button
                    type="button"
                    disabled={creatingWorkspace.pending()}
                    onClick={() => setCreating(false)}
                  >
                    Cancel
                  </button>
                  <button
                    class="primary-action"
                    disabled={creatingWorkspace.pending()}
                  >
                    Create workspace
                  </button>
                </footer>
              </form>
            </WorkspaceDialog>
          </RetainedShow>
        </Loading>
      </Errored>
    </section>
  );
}
