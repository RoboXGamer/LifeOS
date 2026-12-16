import { RetainedShow } from "../../components/ui";
import { createSignal, For, Show } from "solid-js";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { createMutation } from "../../convex";
import { Icon } from "../../Icon";
import {
  Feedback,
  field,
  MemberAvatar,
  useOperation,
  WorkspaceDialog,
  type Member,
  type Team,
} from "./ui";

type MemberAction = { kind: "remove" | "transfer"; member: Member };

const availabilityLabels = {
  free: "Free",
  busy: "Busy",
  open: "Open to collaborate",
};

export function WorkspacePeople(props: {
  workspaceId: Id<"workspaces">;
  team: Team;
  onLeave: () => void;
}) {
  const operations = useOperation();
  const inviteForm = useOperation();
  const preferences = useOperation();
  const workspaceSettings = useOperation();
  const invite = createMutation(api.collaboration.invite);
  const revoke = createMutation(api.collaboration.revokeInvitation);
  const savePreferences = createMutation(api.collaboration.memberSettings);
  const saveWorkspace = createMutation(api.collaboration.workspaceSettings);
  const remove = createMutation(api.collaboration.removeMember);
  const changeRole = createMutation(api.collaboration.setMemberRole);
  const transfer = createMutation(api.collaboration.transferOwnership);
  const [dialog, setDialog] = createSignal<
    "invite" | "preferences" | "settings"
  >();
  const [action, setAction] = createSignal<MemberAction>();
  const me = () =>
    props.team.members.find((entry) => entry.profileId === props.team.me);
  const owner = () => props.team.role === "owner";
  const canManage = () => props.team.role !== "member";
  const mayRemove = (member: Member) =>
    member.role !== "owner" &&
    (member.profileId === props.team.me ||
      owner() ||
      (canManage() && member.role === "member"));
  const mayChangeRole = (member: Member) =>
    owner() && member.profileId !== props.team.me;

  return (
    <>
      <section class="space-surface">
        <header class="space-section-head">
          <div>
            <h3>
              People{" "}
              <span class="space-count">{props.team.members.length}</span>
            </h3>
            <p>See who has access to {props.team.name}.</p>
          </div>
          <div class="collab-actions">
            <button type="button" onClick={() => setDialog("preferences")}>
              My preferences
            </button>
            <Show when={canManage()}>
              <button
                type="button"
                aria-label="Workspace settings"
                title="Workspace settings"
                onClick={() => setDialog("settings")}
              >
                <Icon name="settings" size={17} />
              </button>
              <button
                class="primary-action"
                type="button"
                onClick={() => setDialog("invite")}
              >
                <Icon name="plus" size={16} /> Invite people
              </button>
            </Show>
          </div>
        </header>
        <Feedback operations={operations} />
        <ul class="space-people-list">
          <For
            each={[...props.team.members].sort(
              (a, b) =>
                Number(b.profileId === props.team.me) -
                  Number(a.profileId === props.team.me) ||
                a.name.localeCompare(b.name),
            )}
            keyed={(entry) => entry.profileId}
          >
            {(entry) => (
              <li data-motion-key={entry().profileId} class="space-person">
                <MemberAvatar name={entry().name} color={entry().color} />
                <span class="space-person-name">
                  <strong>
                    @{entry().name}
                    {entry().profileId === props.team.me && (
                      <small> (you)</small>
                    )}
                  </strong>
                  <Show when={entry().availability}>
                    {(value) => <small>{availabilityLabels[value()]}</small>}
                  </Show>
                </span>
                <span class="space-role space-capitalize">{entry().role}</span>
                <Show when={mayChangeRole(entry()) || mayRemove(entry())}>
                  <details class="space-menu">
                    <summary aria-label={`Actions for @${entry().name}`}>
                      <Icon name="more" size={18} />
                    </summary>
                    <div
                      onClick={(event) =>
                        event.currentTarget
                          .closest("details")
                          ?.removeAttribute("open")
                      }
                    >
                      <Show when={mayChangeRole(entry())}>
                        <button
                          type="button"
                          disabled={operations.pending()}
                          onClick={() =>
                            void operations.run(
                              () =>
                                changeRole({
                                  workspaceId: props.workspaceId,
                                  profileId: entry().profileId,
                                  role:
                                    entry().role === "manager"
                                      ? "member"
                                      : "manager",
                                }),
                              "Role updated",
                            )
                          }
                        >
                          {entry().role === "manager"
                            ? "Change to member"
                            : "Make manager"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAction({ kind: "transfer", member: entry() })
                          }
                        >
                          Transfer ownership
                        </button>
                      </Show>
                      <Show when={mayRemove(entry())}>
                        <button
                          class="space-danger-text"
                          type="button"
                          onClick={() =>
                            setAction({ kind: "remove", member: entry() })
                          }
                        >
                          {entry().profileId === props.team.me
                            ? "Leave workspace"
                            : "Remove member"}
                        </button>
                      </Show>
                    </div>
                  </details>
                </Show>
              </li>
            )}
          </For>
        </ul>
      </section>
      <Show when={canManage() && props.team.pending.length > 0}>
        <section class="space-surface">
          <header class="space-section-head">
            <h3>
              Pending invitations{" "}
              <span class="space-count">{props.team.pending.length}</span>
            </h3>
          </header>
          <ul class="space-people-list">
            <For each={props.team.pending} keyed={(entry) => entry._id}>
              {(entry) => (
                <li data-motion-key={entry()._id} class="space-person">
                  <MemberAvatar name={entry().name} />
                  <span class="space-person-name">
                    <strong>@{entry().name}</strong>
                    <small>
                      {entry().expiresAt <= Date.now()
                        ? "Expired"
                        : `Expires ${new Date(entry().expiresAt).toLocaleDateString()}`}
                    </small>
                  </span>
                  <span class="space-role space-capitalize">
                    {entry().role}
                  </span>
                  <Show when={owner() || entry().role === "member"}>
                    <button
                      type="button"
                      disabled={operations.pending()}
                      onClick={() =>
                        void operations.run(
                          () =>
                            revoke({
                              workspaceId: props.workspaceId,
                              inviteId: entry()._id,
                            }),
                          "Invitation canceled",
                        )
                      }
                    >
                      Cancel invitation
                    </button>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </section>
      </Show>
      <RetainedShow when={dialog() === "invite" && canManage()}>
        <WorkspaceDialog
          title="Invite someone"
          pending={inviteForm.pending()}
          onClose={() => setDialog(undefined)}
        >
          <p>
            Enter their Life OS username. They’ll see the invitation under
            Workspaces.
          </p>
          <Feedback operations={inviteForm} />
          <form
            class="space-form"
            onSubmit={inviteForm.submit(async (data) => {
              await invite({
                workspaceId: props.workspaceId,
                username: field(data, "username"),
                role: field(data, "role") === "manager" ? "manager" : "member",
              });
              setDialog(undefined);
            }, false)}
          >
            <label>
              Username
              <input
                name="username"
                placeholder="@username"
                autofocus
                required
                autocomplete="off"
                maxlength={31}
              />
            </label>
            <Show when={owner()}>
              <label>
                Role
                <select name="role">
                  <option value="member">Member</option>
                  <option value="manager">Manager</option>
                </select>
              </label>
              <p class="collab-muted">
                Managers can invite members, assign tasks, and manage workspace
                settings.
              </p>
            </Show>
            <footer>
              <button
                type="button"
                disabled={inviteForm.pending()}
                onClick={() => setDialog(undefined)}
              >
                Cancel
              </button>
              <button class="primary-action" disabled={inviteForm.pending()}>
                Send invitation
              </button>
            </footer>
          </form>
        </WorkspaceDialog>
      </RetainedShow>
      <RetainedShow when={dialog() === "preferences"}>
        <WorkspaceDialog
          title="My workspace preferences"
          pending={preferences.pending()}
          onClose={() => setDialog(undefined)}
        >
          <Feedback operations={preferences} />
          <form
            class="space-form"
            onSubmit={preferences.submit(async (data) => {
              const value = field(data, "availability");
              await savePreferences({
                workspaceId: props.workspaceId,
                color: field(data, "color"),
                availability:
                  value === "free" || value === "busy" || value === "open"
                    ? value
                    : undefined,
              });
              setDialog(undefined);
            }, false)}
          >
            <label>
              Calendar colour
              <input
                name="color"
                type="color"
                value={me()?.color ?? "#7654e8"}
              />
            </label>
            <label>
              Availability
              <select name="availability" value={me()?.availability ?? ""}>
                <option value="">Private</option>
                <option value="free">Free</option>
                <option value="busy">Busy</option>
                <option value="open">Open to collaborate</option>
              </select>
            </label>
            <footer>
              <button
                type="button"
                disabled={preferences.pending()}
                onClick={() => setDialog(undefined)}
              >
                Cancel
              </button>
              <button class="primary-action" disabled={preferences.pending()}>
                Save preferences
              </button>
            </footer>
          </form>
        </WorkspaceDialog>
      </RetainedShow>
      <RetainedShow when={dialog() === "settings" && canManage()}>
        <WorkspaceDialog
          title="Workspace settings"
          pending={workspaceSettings.pending()}
          onClose={() => setDialog(undefined)}
        >
          <p>
            This time zone determines calendar times and the boundaries for
            shared progress reports.
          </p>
          <Feedback operations={workspaceSettings} />
          <form
            class="space-form"
            onSubmit={workspaceSettings.submit(async (data) => {
              await saveWorkspace({
                workspaceId: props.workspaceId,
                timezone: field(data, "timezone"),
              });
              setDialog(undefined);
            }, false)}
          >
            <label>
              Time zone
              <input name="timezone" value={props.team.timezone} required />
            </label>
            <footer>
              <button
                type="button"
                disabled={workspaceSettings.pending()}
                onClick={() => setDialog(undefined)}
              >
                Cancel
              </button>
              <button
                class="primary-action"
                disabled={workspaceSettings.pending()}
              >
                Save time zone
              </button>
            </footer>
          </form>
        </WorkspaceDialog>
      </RetainedShow>
      <RetainedShow when={action()}>
        {(selected) => {
          const mine = () => selected().member.profileId === props.team.me;
          const title = () =>
            selected().kind === "transfer"
              ? "Transfer ownership"
              : mine()
                ? "Leave workspace"
                : "Remove member";
          return (
            <WorkspaceDialog
              title={title()}
              pending={operations.pending()}
              onClose={() => setAction(undefined)}
            >
              <p>
                {selected().kind === "transfer"
                  ? `Make @${selected().member.name} the owner of ${props.team.name}? You’ll remain a manager.`
                  : mine()
                    ? `Leave ${props.team.name}? You’ll need a new invitation to rejoin.`
                    : `Remove @${selected().member.name} from ${props.team.name}? They’ll lose access and their unfinished assignments will need review.`}
              </p>
              <Feedback operations={operations} />
              <footer>
                <button
                  type="button"
                  disabled={operations.pending()}
                  onClick={() => setAction(undefined)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  class="primary-action"
                  disabled={operations.pending()}
                  onClick={() =>
                    void operations.run(async () => {
                      const leaving = selected().kind === "remove" && mine();
                      const args = {
                        workspaceId: props.workspaceId,
                        profileId: selected().member.profileId,
                      };
                      if (selected().kind === "transfer") await transfer(args);
                      else await remove(args);
                      setAction(undefined);
                      if (leaving) props.onLeave();
                    }, "Membership updated")
                  }
                >
                  {title()}
                </button>
              </footer>
            </WorkspaceDialog>
          );
        }}
      </RetainedShow>
    </>
  );
}
