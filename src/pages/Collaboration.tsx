import { createSignal, For, Show, Loading, Errored } from "solid-js";
import { api } from "../../convex/_generated/api";
import { createMutation, createQuery, toError } from "../convex";
import { useWorkspaces } from "../features/workspaces/context";
import { useItems } from "../features/items/context";
import {
  Card,
  Feedback,
  field,
  useOperation,
} from "../features/collaboration/ui";
import { SharedWorkspace } from "../features/collaboration/SharedWorkspace";
import { Productivity } from "../features/collaboration/Productivity";
import { Icon } from "../Icon";
import "./Collaboration.css";

export default function Collaboration() {
  const workspaces = useWorkspaces();
  const items = useItems();
  const invitations = createQuery(
    api.collaboration.invitations,
    {},
    { initialValue: [] },
  );
  const answer = createMutation(api.collaboration.answerInvitation);
  const create = createMutation(api.workspaces.create);
  const select = createMutation(api.workspaces.select);
  const operations = useOperation();
  const [creating, setCreating] = createSignal(false);

  return (
    <section class="collaboration-page">
      <header class="collab-header">
        <div>
          <span class="collab-eyebrow">YOUR WORKSPACE</span>
          <h2>Collaboration</h2>
          <p>
            Bring your work and people together.{" "}
            <span class="collab-current-workspace">
              {workspaces.activeWorkspace()?.name}
            </span>
          </p>
        </div>
        <Show when={items.profile() && !items.profile()?.isAnonymous}>
          <button
            type="button"
            class="primary-action"
            onClick={() => setCreating((value) => !value)}
          >
            <Icon name="plus" size={17} /> New shared workspace
          </button>
        </Show>
      </header>
      <Feedback operations={operations} />
      <Show when={items.profile() && !items.profile()?.isAnonymous}>
        <Show when={creating()}>
          <Card title="Create a shared Workspace">
            <form
              class="collab-form"
              onSubmit={operations.submit(async (data) => {
                const workspaceId = await create({
                  name: field(data, "name"),
                  shared: true,
                  timezone: field(data, "timezone"),
                });
                await select({ workspaceId });
                setCreating(false);
              })}
            >
              <label>
                Name
                <input name="name" required maxlength={80} />
              </label>
              <label>
                Time zone
                <input
                  name="timezone"
                  value={Intl.DateTimeFormat().resolvedOptions().timeZone}
                  required
                />
              </label>
              <button class="primary-action" disabled={operations.pending()}>
                Create Workspace
              </button>
            </form>
          </Card>
        </Show>
        <Show when={(invitations()?.length ?? 0) > 0}>
          <Card title="Workspace invitations">
            <For each={invitations() ?? []} keyed={(value) => value.id}>
              {(invite) => (
                <div class="collab-row">
                  <span>
                    <strong>{invite().name}</strong>{" "}
                    <small>
                      {invite().role} · expires{" "}
                      {new Date(invite().expiresAt).toLocaleDateString()}
                    </small>
                  </span>
                  <div class="collab-actions">
                    <button
                      type="button"
                      disabled={
                        operations.pending() || invite().expiresAt <= Date.now()
                      }
                      onClick={() =>
                        void operations.run(
                          () => answer({ inviteId: invite().id, accept: true }),
                          "Joined Workspace",
                        )
                      }
                    >
                      Join
                    </button>
                    <button
                      type="button"
                      disabled={operations.pending()}
                      onClick={() =>
                        void operations.run(
                          () =>
                            answer({ inviteId: invite().id, accept: false }),
                          "Invitation dismissed",
                        )
                      }
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </For>
          </Card>
        </Show>
      </Show>
      <Errored
        fallback={(error) => (
          <p class="collab-error" role="alert">
            {toError(error()).message}
          </p>
        )}
      >
        <Loading fallback={<p role="status">Loading Workspace…</p>}>
          <Show when={workspaces.activeWorkspace()?.id} keyed>
            {(workspaceId) => (
              <Show
                when={workspaces.activeWorkspace()?.shared}
                fallback={
                  <>
                    <div class="collab-welcome">
                      <div class="collab-welcome-copy">
                        <div class="collab-welcome-icon">
                          <Icon name="users" size={22} />
                        </div>
                        <span class="collab-eyebrow">BETTER TOGETHER</span>
                        <h3>Make room for shared work.</h3>
                        <p>
                          Bring people into a shared workspace for tasks, plans,
                          and progress. Your personal workspace stays yours.
                        </p>
                        <Show
                          when={
                            items.profile() && !items.profile()?.isAnonymous
                          }
                          fallback={
                            <a class="collab-cta" href="/app/login">
                              Sign in to get started{" "}
                              <Icon name="chevronRight" size={16} />
                            </a>
                          }
                        >
                          <button
                            type="button"
                            class="collab-cta"
                            onClick={() => setCreating(true)}
                          >
                            Create a shared workspace{" "}
                            <Icon name="chevronRight" size={16} />
                          </button>
                        </Show>
                      </div>
                      <div
                        class="collab-welcome-aside"
                        aria-label="Workspace types"
                      >
                        <div class="collab-space-row">
                          <span class="collab-space-icon">
                            <Icon name="user" size={17} />
                          </span>
                          <span>
                            <strong>
                              {workspaces.activeWorkspace()?.name ??
                                "Personal workspace"}
                            </strong>
                            <small>Personal workspace</small>
                          </span>
                          <span class="collab-space-badge">PRIVATE</span>
                        </div>
                        <div class="collab-space-row">
                          <span class="collab-space-icon collab-space-icon-shared">
                            <Icon name="users" size={17} />
                          </span>
                          <span>
                            <strong>Shared workspaces</strong>
                            <small>Made for working together</small>
                          </span>
                        </div>
                      </div>
                    </div>
                    <Productivity
                      workspaceId={workspaceId}
                      canManage={true}
                      includeFiles
                    />
                  </>
                }
              >
                <SharedWorkspace workspaceId={workspaceId} />
              </Show>
            )}
          </Show>
        </Loading>
      </Errored>
    </section>
  );
}
