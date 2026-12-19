import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  requireItemAccess,
  requireSharedWorkspace,
  requireWorkspaceAccess,
  workspaceRole,
} from "./lib/auth";
import { recordActivity } from "./lib/collaboration";
import {
  cleanDescription,
  cleanDueDate,
  cleanName,
  cleanTitle,
} from "./lib/validation";
import { requireItemCapacity, setItemTags } from "./items";
import { queueAutomationEvent } from "./lib/automationEvents";

const attachment = v.object({
  name: v.string(),
  contentType: v.string(),
  data: v.string(),
});
const shared = { workspaceId: v.id("workspaces") };

function referenceUrl(value?: string) {
  if (!value) return undefined;
  const parsed = new URL(value);
  if (!["https:", "http:"].includes(parsed.protocol) || value.length > 1000) {
    throw new Error("Enter a valid reference link.");
  }
  return parsed.href;
}

export const createNote = mutation({
  args: {
    ...shared,
    title: v.string(),
    body: v.string(),
    date: v.optional(v.string()),
    url: v.optional(v.string()),
    scheduleMeeting: v.optional(v.boolean()),
    kind: v.union(
      v.literal("journal"),
      v.literal("resource"),
      v.literal("meeting"),
      v.literal("retrospective"),
    ),
  },
  handler: async (ctx, args) => {
    const { workspace, profile } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    const date = cleanDueDate(args.date);
    if (args.scheduleMeeting && (args.kind !== "meeting" || !date)) {
      throw new Error("Choose a meeting date.");
    }
    await requireItemCapacity(ctx, workspace._id, args.scheduleMeeting ? 2 : 1);
    const now = Date.now();
    const title = cleanTitle(args.title);
    const meetingId = args.scheduleMeeting
      ? await ctx.db.insert("items", {
          workspaceId: workspace._id,
          title,
          type: "Event",
          areaId: null,
          parentId: null,
          dueDate: date,
          archived: false,
          createdAt: now,
          updatedAt: now,
        })
      : null;
    const id = await ctx.db.insert("items", {
      workspaceId: workspace._id,
      title: meetingId ? cleanTitle(`${title.slice(0, 230)} notes`) : title,
      type: "Note",
      description: cleanDescription(args.body),
      dueDate: date,
      referenceUrl: referenceUrl(args.url),
      areaId: null,
      parentId: meetingId,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
    await setItemTags(ctx, id, workspace._id, [args.kind]);
    await queueAutomationEvent(ctx, workspace._id, "created", `created:${id}`, {
      itemId: id,
    });
    if (meetingId)
      await queueAutomationEvent(
        ctx,
        workspace._id,
        "created",
        `created:${meetingId}`,
        { itemId: meetingId },
      );
    await recordActivity(
      ctx,
      workspace._id,
      meetingId ? "Scheduled a meeting with notes" : "Added a shared note",
      profile._id,
      id,
    );
    return id;
  },
});

export const comments = query({
  args: { itemId: v.id("items") },
  handler: async (ctx, args) => {
    const { item, workspace } = await requireItemAccess(ctx, args.itemId);
    if (workspace.archived) return [];
    const rows = await ctx.db
      .query("workspaceComments")
      .withIndex("by_itemId_and_createdAt", (q) => q.eq("itemId", item._id))
      .order("desc")
      .take(60);
    return Promise.all(
      rows.reverse().map(async ({ attachment, ...row }) => ({
        ...row,
        file: attachment?.name,
        name:
          (await ctx.db.get("profiles", row.authorId))?.username ??
          "Former member",
        mentioned: await Promise.all(
          row.mentions.map(
            async (id) =>
              (await ctx.db.get("profiles", id))?.username ?? "Former member",
          ),
        ),
      })),
    );
  },
});

export const download = query({
  args: { commentId: v.id("workspaceComments") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get("workspaceComments", args.commentId);
    if (!row) return null;
    const { workspace } = await requireWorkspaceAccess(ctx, row.workspaceId);
    if (workspace.archived) return null;
    const item = await ctx.db.get("items", row.itemId);
    return item?.workspaceId === row.workspaceId
      ? (row.attachment ?? null)
      : null;
  },
});

export const comment = mutation({
  args: {
    itemId: v.id("items"),
    body: v.string(),
    mentions: v.array(v.id("profiles")),
    replyTo: v.optional(v.id("workspaceComments")),
    url: v.optional(v.string()),
    attachment: v.optional(attachment),
  },
  handler: async (ctx, args) => {
    const { item, workspace, profile } = await requireItemAccess(
      ctx,
      args.itemId,
    );
    if (workspace.archived || item.archived)
      throw new Error("Choose an active Item.");
    const body = cleanDescription(args.body);
    if (!body) throw new Error("Enter a comment.");
    const mentions = [...new Set(args.mentions)];
    if (!workspace.shared && mentions.length)
      throw new Error("Mentions require a shared Workspace.");
    if (mentions.length > 10) throw new Error("Mention up to 10 members.");
    for (const mention of mentions) {
      const target = await ctx.db.get("profiles", mention);
      if (!target || !(await workspaceRole(ctx, workspace, target)))
        throw new Error("Mention an active member.");
    }
    if (
      args.replyTo &&
      (await ctx.db.get("workspaceComments", args.replyTo))?.itemId !== item._id
    )
      throw new Error("Choose a comment on this Item.");
    const url = referenceUrl(args.url);
    const file = args.attachment;
    if (
      file &&
      (file.name.length > 120 ||
        file.contentType.length > 100 ||
        file.data.length * 0.75 -
          (file.data.endsWith("==") ? 2 : file.data.endsWith("=") ? 1 : 0) >
          65536 ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
          file.data,
        ))
    ) {
      throw new Error("Attach a file smaller than 64 KiB.");
    }
    await ctx.db.insert("workspaceComments", {
      workspaceId: workspace._id,
      itemId: item._id,
      authorId: profile._id,
      body,
      mentions,
      replyTo: args.replyTo,
      url,
      attachment: file,
      createdAt: Date.now(),
    });
    if (workspace.shared)
      await recordActivity(
        ctx,
        workspace._id,
        "Commented on an item",
        profile._id,
        item._id,
      );
  },
});

export const sessions = query({
  args: shared,
  handler: async (ctx, args) => {
    await requireSharedWorkspace(ctx, args.workspaceId);
    const rows = await ctx.db
      .query("focusSessions")
      .withIndex("by_workspaceId_and_startsAt", (q) =>
        q.eq("workspaceId", args.workspaceId),
      )
      .order("desc")
      .take(40);
    return Promise.all(
      rows.map(async (session) => ({
        ...session,
        participants: await ctx.db
          .query("focusParticipants")
          .withIndex("by_sessionId_and_profileId", (q) =>
            q.eq("sessionId", session._id),
          )
          .take(50),
      })),
    );
  },
});

export const createSession = mutation({
  args: {
    ...shared,
    title: v.string(),
    startsAt: v.number(),
    minutes: v.number(),
    itemId: v.optional(v.id("items")),
    invited: v.array(v.id("profiles")),
  },
  handler: async (ctx, args) => {
    const { workspace, profile } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    if (
      !Number.isInteger(args.minutes) ||
      args.minutes < 1 ||
      args.minutes > 240 ||
      !Number.isFinite(args.startsAt) ||
      Math.abs(args.startsAt - Date.now()) > 365 * 86400000
    )
      throw new Error(
        "Choose a session time and duration from 1 to 240 minutes.",
      );
    if (args.itemId) {
      const item = await ctx.db.get("items", args.itemId);
      if (!item || item.workspaceId !== workspace._id || item.archived)
        throw new Error("Choose an active Workspace Item.");
    }
    const invited = [...new Set([profile._id, ...args.invited])];
    if (invited.length > 50) throw new Error("Too many participants.");
    for (const id of invited) {
      const member = await ctx.db.get("profiles", id);
      if (!member || !(await workspaceRole(ctx, workspace, member)))
        throw new Error("Invite current members.");
    }
    const id = await ctx.db.insert("focusSessions", {
      workspaceId: workspace._id,
      title: cleanName(args.title, "Session title"),
      hostId: profile._id,
      startsAt: args.startsAt,
      minutes: args.minutes,
      itemId: args.itemId,
    });
    for (const profileId of invited)
      await ctx.db.insert("focusParticipants", {
        workspaceId: workspace._id,
        sessionId: id,
        profileId,
      });
    await recordActivity(
      ctx,
      workspace._id,
      "Scheduled a focus session",
      profile._id,
      args.itemId,
    );
  },
});

export const participation = mutation({
  args: {
    ...shared,
    sessionId: v.id("focusSessions"),
    action: v.union(v.literal("join"), v.literal("leave"), v.literal("end")),
  },
  handler: async (ctx, args) => {
    const { workspace, profile, role } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    const session = await ctx.db.get("focusSessions", args.sessionId);
    if (!session || session.workspaceId !== workspace._id || session.endedAt)
      throw new Error("Session is unavailable.");
    const now = Date.now();
    if (args.action === "end") {
      if (session.hostId !== profile._id && role === "member")
        throw new Error("Only the host or a manager can end the session.");
      await ctx.db.patch("focusSessions", session._id, { endedAt: now });
      return;
    }
    const row = await ctx.db
      .query("focusParticipants")
      .withIndex("by_sessionId_and_profileId", (q) =>
        q.eq("sessionId", session._id).eq("profileId", profile._id),
      )
      .unique();
    if (args.action === "leave") {
      if (row)
        await ctx.db.patch("focusParticipants", row._id, { leftAt: now });
      return;
    }
    if (now >= session.startsAt + session.minutes * 60000)
      throw new Error("The session ended.");
    if (row)
      await ctx.db.patch("focusParticipants", row._id, {
        joinedAt: row.joinedAt && !row.leftAt ? row.joinedAt : now,
        leftAt: undefined,
      });
    else
      await ctx.db.insert("focusParticipants", {
        workspaceId: workspace._id,
        sessionId: session._id,
        profileId: profile._id,
        joinedAt: now,
      });
  },
});
