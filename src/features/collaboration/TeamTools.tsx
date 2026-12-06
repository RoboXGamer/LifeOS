import { createEffect, createSignal, For, Show, untrack } from "solid-js";
import { useLocation } from "@solidjs/router";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { createMutation, createQuery, useConvexClient } from "../../convex";
import { useItems } from "../items/context";
import { useItemPanelRoute } from "../items/routing";
import {
  Card,
  Feedback,
  field,
  useClock,
  useOperation,
  type Team,
  type Member,
} from "./ui";

const noteKinds = ["journal", "resource", "meeting", "retrospective"] as const;

export function TeamTools(props: {
  workspaceId: Id<"workspaces">;
  team: Team;
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const operations = useOperation();
  const note = createMutation(api.team.createNote);
  const [kind, setKind] = createSignal<(typeof noteKinds)[number]>("journal");
  const sharedItems = () =>
    items.activeItems.filter((item) => item.workspaceId === props.workspaceId);

  return (
    <>
      <FocusSessions workspaceId={props.workspaceId} team={props.team} />
      <Card title="Workspace notes">
        <div class="collab-actions">
          <For each={noteKinds}>
            {(value) => (
              <button
                type="button"
                aria-pressed={kind() === value ? "true" : "false"}
                onClick={() => setKind(value)}
              >
                {value}
              </button>
            )}
          </For>
        </div>
        <Feedback operations={operations} />
        <For
          each={sharedItems().filter(
            (item) => item.type === "Note" && item.tags.includes(kind()),
          )}
          keyed={(item) => item._id}
          fallback={<p>No notes in this category.</p>}
        >
          {(item) => (
            <div class="collab-row">
              <button type="button" onClick={() => panel.openItem(item()._id)}>
                {item().title}
              </button>
              <Show when={item().referenceUrl}>
                {(href) => (
                  <a href={href()} target="_blank" rel="noreferrer">
                    Reference link
                  </a>
                )}
              </Show>
              <small>{item().dueDate}</small>
            </div>
          )}
        </For>
        <form
          class="collab-form"
          onSubmit={operations.submit((data) =>
            note({
              workspaceId: props.workspaceId,
              kind: kind(),
              title: field(data, "title"),
              body: field(data, "body"),
              date: field(data, "date") || undefined,
              url: field(data, "url") || undefined,
              scheduleMeeting: kind() === "meeting" && data.has("schedule"),
            }),
          )}
        >
          <label>
            Title
            <input name="title" required maxlength={240} />
          </label>
          <label>
            Notes
            <textarea name="body" maxlength={5000} />
          </label>
          <label>
            Reference URL
            <input name="url" type="url" maxlength={1000} />
          </label>
          <label>
            Optional date
            <input name="date" type="date" />
          </label>
          <Show when={kind() === "meeting"}>
            <label>
              <input name="schedule" type="checkbox" /> Add a calendar Event for
              this meeting
            </label>
          </Show>
          <button disabled={operations.pending()}>Add {kind()} note</button>
        </form>
      </Card>
      <ItemFiles workspaceId={props.workspaceId} members={props.team.members} />
    </>
  );
}

export function ItemFiles(props: {
  workspaceId: Id<"workspaces">;
  members?: Member[];
}) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const client = useConvexClient();
  const location = useLocation();
  const operations = useOperation();
  const [selected, setSelected] = createSignal<Id<"items"> | undefined>(
    untrack(() =>
      typeof location.query.discussion === "string"
        ? (location.query.discussion as Id<"items">)
        : undefined,
    ),
  );
  const [reply, setReply] = createSignal<Id<"workspaceComments">>();
  createEffect(
    () => location.query.discussion,
    (id) => {
      if (typeof id === "string") {
        setSelected(id as Id<"items">);
        setReply(undefined);
      }
    },
  );
  const selectedItem = () =>
    items.activeItems.find(
      (item) =>
        item._id === selected() && item.workspaceId === props.workspaceId,
    );
  const rows = createQuery(
    api.team.comments,
    () => (selectedItem() ? { itemId: selectedItem()!._id } : "skip"),
    { initialValue: [] },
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
    <Card
      title={
        props.members ? "Item discussions" : "Private Item files and notes"
      }
    >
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
      <Feedback operations={operations} />
      <Show when={selectedItem()}>
        {(item) => (
          <>
            <button type="button" onClick={() => panel.openItem(item()._id)}>
              Open details
            </button>
            <For
              each={rows() ?? []}
              keyed={(entry) => entry._id}
              fallback={<p>No comments yet.</p>}
            >
              {(entry) => (
                <article class="collab-row">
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
                  <button type="button" onClick={() => setReply(entry()._id)}>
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
              class="collab-form"
              onSubmit={operations.submit(async (data) => {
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
              })}
            >
              <label>
                Comment
                <textarea name="comment" required maxlength={5000} />
              </label>
              <Show when={props.members?.length}>
                <label>
                  Mention members
                  <select name="mentions" multiple>
                    <For
                      each={props.members ?? []}
                      keyed={(member) => member.profileId}
                    >
                      {(member) => (
                        <option value={member().profileId}>
                          {member().name}
                        </option>
                      )}
                    </For>
                  </select>
                </label>
              </Show>
              <label>
                Reference URL
                <input name="reference" type="url" />
              </label>
              <label>
                Attachment (64 KiB max)
                <input name="attachment" type="file" />
              </label>
              <button disabled={operations.pending()}>Post comment</button>
            </form>
          </>
        )}
      </Show>
    </Card>
  );
}

function FocusSessions(props: { workspaceId: Id<"workspaces">; team: Team }) {
  const items = useItems();
  const panel = useItemPanelRoute();
  const operations = useOperation();
  const now = useClock(1000);
  const sessions = createQuery(
    api.team.sessions,
    () => ({ workspaceId: props.workspaceId }),
    { initialValue: [] },
  );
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
    <Card title="Focus sessions">
      <Feedback operations={operations} />
      <For
        each={sessions() ?? []}
        keyed={(session) => session._id}
        fallback={<p>No sessions scheduled.</p>}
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
            <div class="collab-row">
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
      <form
        class="collab-form"
        onSubmit={operations.submit((data) =>
          create({
            workspaceId: props.workspaceId,
            title: field(data, "title"),
            minutes: Number(field(data, "minutes")),
            startsAt: field(data, "starts")
              ? new Date(field(data, "starts")).getTime()
              : Date.now(),
            itemId: (field(data, "item") as Id<"items">) || undefined,
            invited: data.getAll("invite").map(String) as Id<"profiles">[],
          }),
        )}
      >
        <label>
          Session title
          <input name="title" required maxlength={80} />
        </label>
        <label>
          Start (your time zone)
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
        <label>
          Invite members
          <select name="invite" multiple>
            <For
              each={props.team.members.filter(
                (member) => member.profileId !== props.team.me,
              )}
              keyed={(member) => member.profileId}
            >
              {(member) => (
                <option value={member().profileId}>{member().name}</option>
              )}
            </For>
          </select>
        </label>
        <button disabled={operations.pending()}>Schedule session</button>
      </form>
    </Card>
  );
}
