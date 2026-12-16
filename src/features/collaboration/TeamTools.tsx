import { RetainedShow } from "../../components/ui";
import { createSignal, For, Show } from "solid-js";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { createMutation, createQuery, useConvexClient } from "../../convex";
import { useItems } from "../items/context";
import { useItemPanelRoute } from "../items/routing";
import {
  Feedback,
  field,
  useClock,
  useOperation,
  MemberAvatar,
  WorkspaceDialog,
  WorkspaceEmpty,
  type Team,
  type Member,
} from "./ui";
import { Icon } from "../../Icon";

const noteKinds = ["journal", "resource", "meeting", "retrospective"] as const;

export function WorkspaceNotes(props: { workspaceId: Id<"workspaces"> }) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const operations = useOperation();
  const note = createMutation(api.team.createNote);
  type NoteKind = (typeof noteKinds)[number];
  const [filter, setFilter] = createSignal<NoteKind | "all">("all");
  const [kind, setKind] = createSignal<NoteKind>("journal");
  const [composing, setComposing] = createSignal(false);
  const [schedule, setSchedule] = createSignal(false);
  const notes = () =>
    items.activeItems
      .filter(
        (item) =>
          item.workspaceId === props.workspaceId &&
          item.type === "Note" &&
          !item.automationGenerated &&
          (filter() === "all" || item.tags.includes(filter())),
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  const newNote = () => {
    const value = filter();
    setKind(value === "all" ? "journal" : value);
    setSchedule(false);
    setComposing(true);
  };
  return (
    <section class="space-surface">
      <header class="space-section-head">
        <div>
          <h3>Notes</h3>
          <p>
            Keep decisions, meeting notes, and references where everyone can
            find them.
          </p>
        </div>
        <button type="button" class="primary-action" onClick={newNote}>
          <Icon name="plus" size={17} /> New note
        </button>
      </header>
      <div class="space-segments">
        <For each={["all", ...noteKinds] as const}>
          {(value) => (
            <button
              type="button"
              class="space-capitalize"
              aria-pressed={filter() === value ? "true" : "false"}
              onClick={() => setFilter(value)}
            >
              {value === "all" ? "All notes" : value}
            </button>
          )}
        </For>
      </div>
      <For
        each={notes()}
        keyed={(item) => item._id}
        fallback={
          <WorkspaceEmpty
            icon="description"
            title={
              filter() === "all"
                ? "No shared notes yet"
                : "No notes in this category"
            }
            text={
              filter() === "all"
                ? "Add a note to share useful context with the workspace."
                : undefined
            }
          />
        }
      >
        {(item) => (
          <button
            data-motion-key={item()._id}
            type="button"
            class="space-directory-row space-note-row"
            onClick={() => panel.openItem(item()._id)}
          >
            <span class="space-tile-icon">
              <Icon name="description" size={18} />
            </span>
            <span>
              <strong>{item().title}</strong>
              <Show when={item().description}>
                <small>{item().description}</small>
              </Show>
            </span>
            <Show when={noteKinds.find((value) => item().tags.includes(value))}>
              {(value) => (
                <span class="space-role space-capitalize">{value()}</span>
              )}
            </Show>
            <Icon name="chevronRight" size={16} />
          </button>
        )}
      </For>
      <RetainedShow when={composing()}>
        <WorkspaceDialog
          title="New note"
          pending={operations.pending()}
          onClose={() => setComposing(false)}
        >
          <Feedback operations={operations} />
          <form
            class="space-form"
            onSubmit={operations.submit(
              async (data) => {
                const id = await note({
                  workspaceId: props.workspaceId,
                  kind: kind(),
                  title: field(data, "title"),
                  body: field(data, "body"),
                  date: field(data, "date") || undefined,
                  url: field(data, "url") || undefined,
                  scheduleMeeting: kind() === "meeting" && schedule(),
                });
                setFilter("all");
                setComposing(false);
                panel.openItem(id);
              },
              false,
              "",
            )}
          >
            <label>
              Title
              <input
                name="title"
                required
                autofocus
                maxlength={240}
                placeholder="Name this note"
              />
            </label>
            <label>
              Notes
              <textarea
                name="body"
                maxlength={5000}
                rows={5}
                placeholder="Write something the team should know…"
              />
            </label>
            <label>
              Category
              <select
                name="kind"
                value={kind()}
                onChange={(event) => {
                  setKind(event.currentTarget.value as NoteKind);
                  setSchedule(false);
                }}
              >
                <For each={noteKinds}>
                  {(value) => (
                    <option value={value}>
                      {value[0].toUpperCase() + value.slice(1)}
                    </option>
                  )}
                </For>
              </select>
            </label>
            <label class="space-check">
              <Show when={kind() === "meeting"}>
                <input
                  type="checkbox"
                  checked={schedule()}
                  onChange={(event) => setSchedule(event.currentTarget.checked)}
                />{" "}
                Add this meeting to the calendar
              </Show>
            </label>
            <label>
              {schedule() ? "Meeting date" : "Date (optional)"}
              <input name="date" type="date" required={schedule()} />
            </label>
            <label>
              Reference link (optional)
              <input
                name="url"
                type="url"
                maxlength={1000}
                placeholder="https://"
              />
            </label>
            <footer>
              <button
                type="button"
                disabled={operations.pending()}
                onClick={() => setComposing(false)}
              >
                Cancel
              </button>
              <button class="primary-action" disabled={operations.pending()}>
                Save note
              </button>
            </footer>
          </form>
        </WorkspaceDialog>
      </RetainedShow>
    </section>
  );
}

export function ItemFiles(props: {
  workspaceId: Id<"workspaces">;
  members?: Member[];
  itemId?: Id<"items">;
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const client = useConvexClient();
  const operations = useOperation();
  const [selected, setSelected] = createSignal<Id<"items">>();
  const [reply, setReply] = createSignal<Id<"workspaceComments">>();
  const selectedItem = () =>
    items.activeItems.find(
      (item) =>
        item._id === (props.itemId ?? selected()) &&
        item.workspaceId === props.workspaceId,
    );
  const rows = createQuery(api.team.comments, () =>
    selectedItem() ? { itemId: selectedItem()!._id } : "skip",
  );
  const comment = createMutation(api.team.comment);
  const download = (commentId: Id<"workspaceComments">) =>
    operations.run(async () => {
      const file = await client.query(api.team.download, { commentId });
      if (!file) throw new Error("Attachment unavailable.");
      const bytes = Uint8Array.from(atob(file.data), (char) =>
        char.charCodeAt(0),
      );
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/octet-stream" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "Attachment downloaded");

  return (
    <section class="space-item-section space-discussion">
      <Show when={props.members || !props.itemId}>
        <header>
          <h4>{props.members ? "Discussion" : "Notes and files"}</h4>
        </header>
      </Show>
      <Show when={!props.itemId}>
        <label>
          Workspace Item{" "}
          <select
            value={selected() ?? ""}
            onChange={(event) => {
              setSelected(
                (event.currentTarget.value as Id<"items">) || undefined,
              );
              setReply(undefined);
            }}
          >
            <option value="">Choose an Item</option>
            <For
              each={items.activeItems.filter(
                (item) =>
                  item.workspaceId === props.workspaceId &&
                  !item._id.startsWith("temp-"),
              )}
              keyed={(item) => item._id}
            >
              {(item) => <option value={item()._id}>{item().title}</option>}
            </For>
          </select>
        </label>
      </Show>
      <Feedback operations={operations} />
      <Show when={selectedItem()}>
        {(item) => (
          <>
            <Show when={!props.itemId}>
              <button type="button" onClick={() => panel.openItem(item()._id)}>
                Open details
              </button>
            </Show>
            <For
              each={rows() ?? []}
              keyed={(entry) => entry._id}
              fallback={
                <p class="collab-muted">
                  {props.members
                    ? "No comments yet. Start the conversation."
                    : "No notes or files yet."}
                </p>
              }
            >
              {(entry) => (
                <article data-motion-key={entry()._id} class="space-comment">
                  <MemberAvatar name={entry().name} size="small" />
                  <div>
                    <strong>{entry().name}</strong>{" "}
                    <small>
                      {new Date(entry().createdAt).toLocaleString()}
                    </small>
                    <Show when={entry().replyTo}>
                      <small> · Reply</small>
                    </Show>
                    <p>{entry().body}</p>
                    <Show when={entry().mentioned.length}>
                      <small>
                        {entry()
                          .mentioned.map((name) => "@" + name)
                          .join(", ")}
                      </small>
                    </Show>
                    <Show when={entry().url}>
                      <p>
                        <a href={entry().url} target="_blank" rel="noreferrer">
                          Reference link
                        </a>
                      </p>
                    </Show>
                    <Show when={entry().file}>
                      <button
                        type="button"
                        disabled={operations.pending()}
                        onClick={() => void download(entry()._id)}
                      >
                        {entry().file}
                      </button>
                    </Show>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReply(entry()._id);
                      document.getElementById(`comment-${item()._id}`)?.focus();
                    }}
                  >
                    Reply
                  </button>
                </article>
              )}
            </For>
            <Show when={reply()}>
              <p>
                Replying to{" "}
                {rows()?.find((entry) => entry._id === reply())?.name ??
                  "a comment"}{" "}
                <button type="button" onClick={() => setReply(undefined)}>
                  Cancel reply
                </button>
              </p>
            </Show>
            <form
              class="space-form space-comment-form"
              onSubmit={operations.submit(
                async (data) => {
                  const selectedFile = data.get("attachment");
                  const file =
                    selectedFile instanceof File && selectedFile.size > 0
                      ? selectedFile
                      : undefined;
                  if (file && file.size > 65536)
                    throw new Error("Attach a file up to 64 KiB.");
                  const attachment = file
                    ? {
                        name: file.name,
                        contentType: file.type,
                        data: btoa(
                          String.fromCharCode(
                            ...new Uint8Array(await file.arrayBuffer()),
                          ),
                        ),
                      }
                    : undefined;
                  await comment({
                    itemId: item()._id,
                    body: field(data, "comment"),
                    replyTo: reply(),
                    url: field(data, "reference") || undefined,
                    mentions: data
                      .getAll("mentions")
                      .map(String) as Id<"profiles">[],
                    attachment,
                  });
                  setReply(undefined);
                },
                true,
                "",
              )}
            >
              <label>
                {props.members ? "Write a comment" : "Write a note"}
                <textarea
                  id={`comment-${item()._id}`}
                  name="comment"
                  required
                  maxlength={5000}
                  rows={2}
                  placeholder={
                    props.members
                      ? "Share an update or ask a question…"
                      : "Add context to this item…"
                  }
                />
              </label>
              <details class="space-comment-extra">
                <summary>
                  Attach a file, add a link
                  {props.members ? ", or mention someone" : ""}
                </summary>
                <Show when={props.members?.length}>
                  <fieldset class="space-assignee-picker">
                    <legend>Mention people</legend>
                    <For
                      each={props.members ?? []}
                      keyed={(member) => member.profileId}
                    >
                      {(member) => (
                        <label>
                          <input
                            type="checkbox"
                            name="mentions"
                            value={member().profileId}
                          />{" "}
                          @{member().name}
                        </label>
                      )}
                    </For>
                  </fieldset>
                </Show>
                <label>
                  Reference URL
                  <input name="reference" type="url" />
                </label>
                <label>
                  Attachment (64 KiB max)
                  <input name="attachment" type="file" />
                </label>
              </details>
              <footer>
                <button class="primary-action" disabled={operations.pending()}>
                  {props.members ? "Post comment" : "Save note"}
                </button>
              </footer>
            </form>
          </>
        )}
      </Show>
    </section>
  );
}

export function FocusSessions(props: {
  workspaceId: Id<"workspaces">;
  team: Team;
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const operations = useOperation();
  const schedule = useOperation();
  const [composing, setComposing] = createSignal(false);
  const now = useClock(1000);
  const sessions = createQuery(api.team.sessions, () => ({
    workspaceId: props.workspaceId,
  }));
  const create = createMutation(api.team.createSession);
  const participation = createMutation(api.team.participation);
  const name = (id: Id<"profiles">) =>
    props.team.members.find((member) => member.profileId === id)?.name ??
    "Former member";
  const duration = (milliseconds: number) => {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    return (
      String(Math.floor(seconds / 60)) +
      ":" +
      String(seconds % 60).padStart(2, "0")
    );
  };
  return (
    <section class="space-surface space-sessions">
      <header class="space-section-head">
        <div>
          <h3>Focus sessions</h3>
          <p>Set aside time to work together.</p>
        </div>
        <button type="button" onClick={() => setComposing(true)}>
          <Icon name="plus" size={16} /> Schedule session
        </button>
      </header>
      <Feedback operations={operations} />
      <For
        each={sessions() ?? []}
        keyed={(session) => session._id}
        fallback={<p class="space-inline-empty">No sessions scheduled.</p>}
      >
        {(session) => {
          const end = () =>
            session().endedAt ?? session().startsAt + session().minutes * 60000;
          const me = () =>
            session().participants.find(
              (row) => row.profileId === props.team.me,
            );
          const act = (action: "join" | "leave" | "end") =>
            operations.run(() =>
              participation({
                workspaceId: props.workspaceId,
                sessionId: session()._id,
                action,
              }),
            );
          return (
            <div data-motion-key={session()._id} class="collab-row">
              <div>
                <strong>{session().title}</strong>{" "}
                <small>
                  {new Date(session().startsAt).toLocaleString()} ·{" "}
                  {session().minutes} min
                </small>
                <p>
                  {session().endedAt || end() <= now()
                    ? "Ended"
                    : session().startsAt > now()
                      ? "Starts in " + duration(session().startsAt - now())
                      : "Time left " + duration(end() - now())}
                </p>
                <Show when={me()?.joinedAt && !me()?.leftAt}>
                  <p>
                    My focus time{" "}
                    {duration(
                      Math.min(now(), end()) -
                        Math.max(me()!.joinedAt!, session().startsAt),
                    )}
                  </p>
                </Show>
                <small>
                  {session()
                    .participants.map(
                      (row) =>
                        name(row.profileId) +
                        (row.leftAt
                          ? " (left)"
                          : row.joinedAt
                            ? " (joined)"
                            : " (invited)"),
                    )
                    .join(" · ")}
                </small>
              </div>
              <div class="collab-actions">
                <Show when={session().itemId}>
                  {(itemId) => (
                    <button
                      type="button"
                      onClick={() => panel.openItem(itemId())}
                    >
                      Linked Item
                    </button>
                  )}
                </Show>
                <Show when={end() > now() && !session().endedAt}>
                  <button
                    type="button"
                    disabled={operations.pending()}
                    onClick={() =>
                      void act(
                        me()?.joinedAt && !me()?.leftAt ? "leave" : "join",
                      )
                    }
                  >
                    {me()?.joinedAt && !me()?.leftAt
                      ? "Leave session"
                      : "Join session"}
                  </button>
                  <Show
                    when={
                      session().hostId === props.team.me ||
                      props.team.role !== "member"
                    }
                  >
                    <button
                      type="button"
                      disabled={operations.pending()}
                      onClick={() => void act("end")}
                    >
                      End
                    </button>
                  </Show>
                </Show>
              </div>
            </div>
          );
        }}
      </For>
      <RetainedShow when={composing()}>
        <WorkspaceDialog
          title="Schedule a focus session"
          onClose={() => setComposing(false)}
          pending={schedule.pending()}
        >
          <Feedback operations={schedule} />
          <form
            class="space-form"
            onSubmit={schedule.submit(
              async (data) => {
                await create({
                  workspaceId: props.workspaceId,
                  title: field(data, "title"),
                  minutes: Number(field(data, "minutes")),
                  startsAt: field(data, "starts")
                    ? new Date(field(data, "starts")).getTime()
                    : Date.now(),
                  itemId: (field(data, "item") as Id<"items">) || undefined,
                  invited: data
                    .getAll("invite")
                    .map(String) as Id<"profiles">[],
                });
                setComposing(false);
              },
              false,
              "",
            )}
          >
            <label>
              Session title
              <input
                name="title"
                required
                autofocus
                maxlength={80}
                placeholder="What will you work on?"
              />
            </label>
            <label>
              Start (your time zone, leave blank to start now)
              <input name="starts" type="datetime-local" />
            </label>
            <label>
              Minutes
              <input
                name="minutes"
                type="number"
                value={25}
                min={1}
                max={240}
                required
              />
            </label>
            <label>
              Linked Item
              <select name="item">
                <option value="">None</option>
                <For
                  each={items.activeItems.filter(
                    (item) => item.workspaceId === props.workspaceId,
                  )}
                  keyed={(item) => item._id}
                >
                  {(item) => <option value={item()._id}>{item().title}</option>}
                </For>
              </select>
            </label>
            <Show when={props.team.members.length > 1}>
              <fieldset class="space-assignee-picker">
                <legend>Invite people</legend>
                <For
                  each={props.team.members.filter(
                    (member) => member.profileId !== props.team.me,
                  )}
                  keyed={(member) => member.profileId}
                >
                  {(member) => (
                    <label>
                      <input
                        type="checkbox"
                        name="invite"
                        value={member().profileId}
                      />{" "}
                      @{member().name}
                    </label>
                  )}
                </For>
              </fieldset>
            </Show>
            <footer>
              <button
                type="button"
                disabled={schedule.pending()}
                onClick={() => setComposing(false)}
              >
                Cancel
              </button>
              <button class="primary-action" disabled={schedule.pending()}>
                Schedule session
              </button>
            </footer>
          </form>
        </WorkspaceDialog>
      </RetainedShow>
    </section>
  );
}
