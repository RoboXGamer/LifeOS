import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  requireItemAccess,
  requireProfile,
  requireSharedWorkspace,
  requireWorkspaceManager,
  requireWorkspaceOwner,
  visibleWorkspaces,
  workspaceMembership,
  workspaceRole,
} from "./lib/auth";
import {
  assignmentsFor,
  checkedTimezone,
  recordActivity,
  refreshSharedCompletion,
  todayInTimezone,
} from "./lib/collaboration";
import { cleanColor, cleanDueDate, cleanUsername } from "./lib/validation";

const roleInput = v.union(v.literal("member"), v.literal("manager"));
const workspaceArgs = { workspaceId: v.id("workspaces") };
const colors = [
  "#7654e8",
  "#008775",
  "#366ae3",
  "#b14fa3",
  "#c2641c",
  "#426d3e",
];

export const invitations = query({
  args: {},
  handler: async (ctx) => {
    const profile = await requireProfile(ctx);
    if (profile.isAnonymous) return [];
    const invites = await ctx.db
      .query("workspaceInvites")
      .withIndex("by_profileId", (q) => q.eq("profileId", profile._id))
      .take(100);
    const results = await Promise.all(
      invites.map(async (invite) => {
        const workspace = await ctx.db.get("workspaces", invite.workspaceId);
        return workspace?.shared && !workspace.archived
          ? {
              id: invite._id,
              name: workspace.name,
              role: invite.role,
              expiresAt: invite.expiresAt,
            }
          : null;
      }),
    );
    return results.filter((row) => row !== null);
  },
});

export const invite = mutation({
  args: { ...workspaceArgs, username: v.string(), role: roleInput },
  handler: async (ctx, args) => {
    const { workspace, role, profile } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    requireWorkspaceManager(role);
    if (args.role === "manager" && role !== "owner")
      throw new Error("Only the owner can appoint a manager.");
    const username = cleanUsername(args.username.trim().replace(/^@/, ""));
    const target = await ctx.db
      .query("profiles")
      .withIndex("by_normalizedUsername", (q) =>
        q.eq("normalizedUsername", username),
      )
      .unique();
    if (!target || target.isAnonymous || target.suspended)
      throw new Error("That permanent account is unavailable.");
    if (await workspaceRole(ctx, workspace, target))
      throw new Error("This person already belongs to the Workspace.");
    const existing = await ctx.db
      .query("workspaceInvites")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id).eq("profileId", target._id),
      )
      .unique();
    const expiresAt = Date.now() + 7 * 86400000;
    if (existing)
      await ctx.db.patch("workspaceInvites", existing._id, {
        role: args.role,
        expiresAt,
      });
    else {
      const invitations = await ctx.db
        .query("workspaceInvites")
        .withIndex("by_workspaceId_and_profileId", (q) =>
          q.eq("workspaceId", workspace._id),
        )
        .take(51);
      if (invitations.length >= 50)
        throw new Error("Resolve existing invitations first.");
      await ctx.db.insert("workspaceInvites", {
        workspaceId: workspace._id,
        profileId: target._id,
        role: args.role,
        expiresAt,
      });
    }
    await recordActivity(ctx, workspace._id, "Invited a member", profile._id);
  },
});

export const answerInvitation = mutation({
  args: { inviteId: v.id("workspaceInvites"), accept: v.boolean() },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    const invite = await ctx.db.get("workspaceInvites", args.inviteId);
    if (!invite || invite.profileId !== profile._id || profile.isAnonymous)
      throw new Error("Invitation not found.");
    if (!args.accept) {
      await ctx.db.delete("workspaceInvites", invite._id);
      return;
    }
    const workspace = await ctx.db.get("workspaces", invite.workspaceId);
    if (
      !workspace?.shared ||
      workspace.archived ||
      invite.expiresAt <= Date.now()
    )
      throw new Error("This invitation expired.");
    const profileMemberships = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_profileId", (q) => q.eq("profileId", profile._id))
      .take(100);
    const members = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id),
      )
      .take(50);
    if (members.length >= 50 || profileMemberships.length >= 100)
      throw new Error("Membership limit reached.");
    if (!(await workspaceMembership(ctx, workspace._id, profile._id))) {
      const color =
        colors.find((candidate) =>
          members.every((member) => member.color !== candidate),
        ) ??
        `#${((((members.length + 1) * 0x315a77) % 0xa0a0a0) + 0x202020).toString(16).padStart(6, "0")}`;
      await ctx.db.insert("workspaceMembers", {
        workspaceId: workspace._id,
        profileId: profile._id,
        role: invite.role,
        color,
        joinedAt: Date.now(),
      });
      await recordActivity(
        ctx,
        workspace._id,
        "Joined the Workspace",
        profile._id,
      );
    }
    await ctx.db.delete("workspaceInvites", invite._id);
    await ctx.db.patch("profiles", profile._id, {
      activeWorkspaceId: workspace._id,
    });
  },
});

export const revokeInvitation = mutation({
  args: { ...workspaceArgs, inviteId: v.id("workspaceInvites") },
  handler: async (ctx, args) => {
    const { role } = await requireSharedWorkspace(ctx, args.workspaceId);
    requireWorkspaceManager(role);
    const invite = await ctx.db.get("workspaceInvites", args.inviteId);
    if (
      !invite ||
      invite.workspaceId !== args.workspaceId ||
      (invite.role === "manager" && role !== "owner")
    )
      throw new Error("Invitation not found.");
    await ctx.db.delete("workspaceInvites", invite._id);
  },
});

export const memberSettings = mutation({
  args: {
    ...workspaceArgs,
    color: v.string(),
    availability: v.optional(
      v.union(v.literal("free"), v.literal("busy"), v.literal("open")),
    ),
  },
  handler: async (ctx, args) => {
    const { profile, workspace } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    const member = await workspaceMembership(ctx, workspace._id, profile._id);
    if (!member) throw new Error("Membership not found.");
    const color = cleanColor(args.color).toLowerCase();
    const members = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id),
      )
      .collect();
    if (members.some((row) => row._id !== member._id && row.color === color))
      throw new Error("Choose a distinct color.");
    await ctx.db.patch("workspaceMembers", member._id, {
      color,
      availability: args.availability,
    });
  },
});

export const workspaceSettings = mutation({
  args: { ...workspaceArgs, timezone: v.string() },
  handler: async (ctx, args) => {
    const { role } = await requireSharedWorkspace(ctx, args.workspaceId);
    requireWorkspaceManager(role);
    await ctx.db.patch("workspaces", args.workspaceId, {
      timezone: checkedTimezone(args.timezone),
      updatedAt: Date.now(),
    });
  },
});

export const setMemberRole = mutation({
  args: { ...workspaceArgs, profileId: v.id("profiles"), role: roleInput },
  handler: async (ctx, args) => {
    const { workspace, profile } = await requireWorkspaceOwner(
      ctx,
      args.workspaceId,
    );
    if (
      !workspace.shared ||
      workspace.archived ||
      args.profileId === profile._id
    )
      throw new Error("Choose another member.");
    const member = await workspaceMembership(
      ctx,
      workspace._id,
      args.profileId,
    );
    if (!member) throw new Error("Membership not found.");
    await ctx.db.patch("workspaceMembers", member._id, { role: args.role });
    await recordActivity(
      ctx,
      workspace._id,
      "Changed a member role",
      profile._id,
    );
  },
});

export const transferOwnership = mutation({
  args: { ...workspaceArgs, profileId: v.id("profiles") },
  handler: async (ctx, args) => {
    const { workspace, profile } = await requireWorkspaceOwner(
      ctx,
      args.workspaceId,
    );
    const target = await ctx.db.get("profiles", args.profileId);
    if (
      !workspace.shared ||
      workspace.archived ||
      !target ||
      target._id === profile._id ||
      !(await workspaceRole(ctx, workspace, target))
    )
      throw new Error("Choose an active member.");
    const owned = await ctx.db
      .query("workspaces")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", target._id))
      .take(100);
    if (owned.length >= 100)
      throw new Error("The new owner has reached the Workspace limit.");
    await ctx.db.patch("workspaces", workspace._id, {
      ownerId: target._id,
      updatedAt: Date.now(),
    });
    await recordActivity(
      ctx,
      workspace._id,
      "Transferred ownership",
      profile._id,
    );
  },
});

export const removeMember = mutation({
  args: { ...workspaceArgs, profileId: v.id("profiles") },
  handler: async (ctx, args) => {
    const { workspace, role, profile } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    if (args.profileId === workspace.ownerId)
      throw new Error("Transfer ownership before leaving.");
    const member = await workspaceMembership(
      ctx,
      workspace._id,
      args.profileId,
    );
    if (!member) return;
    if (
      profile._id !== args.profileId &&
      (role === "member" || (member.role === "manager" && role !== "owner"))
    )
      throw new Error("You cannot remove this member.");
    await ctx.db.delete("workspaceMembers", member._id);
    const assignments = await ctx.db
      .query("taskAssignments")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id).eq("profileId", args.profileId),
      )
      .collect();
    for (const assignment of assignments) {
      if (assignment.state === "pending")
        await ctx.db.patch("taskAssignments", assignment._id, {
          state: "vacant",
        });
    }
    const grant = await ctx.db
      .query("progressGrants")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id).eq("profileId", args.profileId),
      )
      .unique();
    if (grant) await ctx.db.delete("progressGrants", grant._id);
    const shares = await ctx.db
      .query("itemShares")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id).eq("profileId", args.profileId),
      )
      .collect();
    for (const share of shares) await ctx.db.delete("itemShares", share._id);
    const participants = await ctx.db
      .query("focusParticipants")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id).eq("profileId", args.profileId),
      )
      .collect();
    for (const row of participants)
      if (!row.leftAt)
        await ctx.db.patch("focusParticipants", row._id, {
          leftAt: Date.now(),
        });
    const removed = await ctx.db.get("profiles", args.profileId);
    if (removed?.activeWorkspaceId === workspace._id) {
      const fallback = (await visibleWorkspaces(ctx, removed))[0]?.workspace
        ._id;
      await ctx.db.patch("profiles", removed._id, {
        activeWorkspaceId: fallback,
      });
    }
    await recordActivity(
      ctx,
      workspace._id,
      profile._id === args.profileId
        ? "Left the Workspace"
        : "Removed a member",
      profile._id,
    );
  },
});

export const overview = query({
  args: workspaceArgs,
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    const role =
      workspace?.shared &&
      !workspace.archived &&
      (await workspaceRole(ctx, workspace, profile));
    if (!role || !workspace) return null;
    const [records, activity, pending] = await Promise.all([
      ctx.db
        .query("workspaceMembers")
        .withIndex("by_workspaceId_and_profileId", (q) =>
          q.eq("workspaceId", workspace._id),
        )
        .take(50),
      ctx.db
        .query("workspaceActivity")
        .withIndex("by_workspaceId_and_at", (q) =>
          q.eq("workspaceId", workspace._id),
        )
        .order("desc")
        .take(35),
      role === "member"
        ? []
        : ctx.db
            .query("workspaceInvites")
            .withIndex("by_workspaceId_and_profileId", (q) =>
              q.eq("workspaceId", workspace._id),
            )
            .take(50),
    ]);
    const names = new Map<Id<"profiles">, string>();
    const nameFor = async (id: Id<"profiles">) => {
      const cached = names.get(id);
      if (cached) return cached;
      const name =
        (await ctx.db.get("profiles", id))?.username ?? "Former member";
      names.set(id, name);
      return name;
    };
    return {
      me: profile._id,
      role,
      name: workspace.name,
      timezone: workspace.timezone ?? "UTC",
      members: await Promise.all(
        records.map(async (member) => ({
          ...member,
          name: await nameFor(member.profileId),
          role:
            member.profileId === workspace.ownerId
              ? ("owner" as const)
              : member.role,
        })),
      ),
      activity: await Promise.all(
        activity.map(async (entry) => ({
          ...entry,
          actor: entry.actorId ? await nameFor(entry.actorId) : "Life OS",
        })),
      ),
      pending: await Promise.all(
        pending.map(async (entry) => ({
          ...entry,
          name: await nameFor(entry.profileId),
        })),
      ),
    };
  },
});

export const assignments = query({
  args: workspaceArgs,
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    if (
      !workspace?.shared ||
      workspace.archived ||
      !(await workspaceRole(ctx, workspace, profile))
    )
      return [];
    return await ctx.db
      .query("taskAssignments")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", args.workspaceId),
      )
      .collect();
  },
});

export const assign = mutation({
  args: {
    itemId: v.id("items"),
    profiles: v.array(v.id("profiles")),
    mode: v.union(v.literal("single"), v.literal("all")),
  },
  handler: async (ctx, args) => {
    const { item, workspace, role, profile } = await requireItemAccess(
      ctx,
      args.itemId,
    );
    requireWorkspaceManager(role);
    if (
      !workspace.shared ||
      workspace.archived ||
      item.archived ||
      item.type !== "Task"
    )
      throw new Error("Choose an active shared Task.");
    if (item.status === "Done")
      throw new Error("Reopen this Task before reassigning.");
    const profiles = [...new Set(args.profiles)];
    if (profiles.length > 50 || (args.mode === "single" && profiles.length > 1))
      throw new Error("Choose a valid set of assignees.");
    const previous = await assignmentsFor(ctx, item._id);
    for (const profileId of profiles) {
      const assignee = await ctx.db.get("profiles", profileId);
      if (!assignee || !(await workspaceRole(ctx, workspace, assignee)))
        throw new Error("Choose current members.");
    }
    if (previous.length + profiles.length > 500)
      throw new Error("Assignment history limit reached for this Task.");
    for (const entry of previous) {
      if (entry.state === "pending" && !profiles.includes(entry.profileId))
        await ctx.db.patch("taskAssignments", entry._id, { state: "waived" });
    }
    for (const profileId of profiles) {
      if (
        !previous.some(
          (row) =>
            row.profileId === profileId &&
            (row.state === "done" || row.state === "pending"),
        )
      ) {
        const vacancy = previous.find(
          (row) => row.profileId === profileId && row.state === "vacant",
        );
        if (vacancy)
          await ctx.db.patch("taskAssignments", vacancy._id, {
            state: "pending",
          });
        else
          await ctx.db.insert("taskAssignments", {
            workspaceId: workspace._id,
            itemId: item._id,
            profileId,
            state: "pending",
          });
      }
    }
    if (
      args.mode === "single" &&
      (await assignmentsFor(ctx, item._id)).filter(
        (row) => row.state !== "waived",
      ).length > 1
    )
      throw new Error(
        "Resolve other assignments before changing to single-assignee mode.",
      );
    await ctx.db.patch("items", item._id, {
      sharedCompletion: args.mode,
      updatedAt: Date.now(),
    });
    await refreshSharedCompletion(ctx, item);
    await recordActivity(
      ctx,
      workspace._id,
      "Updated assignments",
      profile._id,
      item._id,
    );
  },
});

export const resolveVacancy = mutation({
  args: {
    assignmentId: v.id("taskAssignments"),
    replacement: v.optional(v.id("profiles")),
  },
  handler: async (ctx, args) => {
    const assignment = await ctx.db.get("taskAssignments", args.assignmentId);
    if (!assignment || assignment.state !== "vacant")
      throw new Error("Assignment is unavailable.");
    const { item, workspace, role, profile } = await requireItemAccess(
      ctx,
      assignment.itemId,
    );
    requireWorkspaceManager(role);
    if (!workspace.shared || workspace.archived || item.archived)
      throw new Error("Restore the Task first.");
    if (args.replacement) {
      const replacement = await ctx.db.get("profiles", args.replacement);
      const existing = await assignmentsFor(ctx, item._id);
      if (
        !replacement ||
        !(await workspaceRole(ctx, workspace, replacement)) ||
        existing.some(
          (row) =>
            row._id !== assignment._id &&
            row.profileId === replacement._id &&
            row.state !== "waived",
        )
      )
        throw new Error("Choose an unassigned active member.");
      await ctx.db.patch("taskAssignments", assignment._id, {
        state: "pending",
        profileId: replacement._id,
      });
    } else
      await ctx.db.patch("taskAssignments", assignment._id, {
        state: "waived",
      });
    await refreshSharedCompletion(ctx, item);
    await recordActivity(
      ctx,
      workspace._id,
      args.replacement
        ? "Reassigned a vacant assignment"
        : "Waived an assignment",
      profile._id,
      item._id,
    );
  },
});

export const reopen = mutation({
  args: { itemId: v.id("items"), profileId: v.id("profiles") },
  handler: async (ctx, args) => {
    const { item, workspace, role, profile } = await requireItemAccess(
      ctx,
      args.itemId,
    );
    if (
      !workspace.shared ||
      workspace.archived ||
      item.archived ||
      item.type !== "Task"
    )
      throw new Error("Choose an active shared Task.");
    if (profile._id !== args.profileId) requireWorkspaceManager(role);
    const target = await ctx.db.get("profiles", args.profileId);
    if (!target || !(await workspaceRole(ctx, workspace, target)))
      throw new Error("Choose a current assignee.");
    const assignment = (await assignmentsFor(ctx, item._id)).find(
      (row) => row.profileId === target._id && row.state === "done",
    );
    if (!assignment) return;
    await ctx.db.patch("taskAssignments", assignment._id, {
      state: "pending",
      completedAt: undefined,
    });
    await refreshSharedCompletion(ctx, item);
    await recordActivity(
      ctx,
      workspace._id,
      "Reopened an assignment",
      profile._id,
      item._id,
    );
  },
});

export const scheduleEvent = mutation({
  args: {
    itemId: v.id("items"),
    date: v.string(),
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    eventMemberId: v.optional(v.id("profiles")),
  },
  handler: async (ctx, args) => {
    const { item, workspace, profile } = await requireItemAccess(
      ctx,
      args.itemId,
    );
    if (!workspace.shared || workspace.archived || item.archived)
      throw new Error("Choose an active shared Item.");
    const dueDate = cleanDueDate(args.date);
    if (!dueDate) throw new Error("Choose a date.");
    const { startsAt, endsAt } = args;
    if (
      (endsAt !== undefined && startsAt === undefined) ||
      (startsAt !== undefined &&
        (!Number.isFinite(startsAt) ||
          Math.abs(startsAt) > 8640000000000000 ||
          todayInTimezone(startsAt, workspace.timezone ?? "UTC") !== dueDate ||
          (endsAt !== undefined &&
            (!Number.isFinite(endsAt) ||
              endsAt <= startsAt ||
              endsAt - startsAt > 7 * 86400000))))
    ) {
      throw new Error("Enter a start on the selected day and an end after it.");
    }
    if (args.eventMemberId) {
      const member = await ctx.db.get("profiles", args.eventMemberId);
      if (
        item.type !== "Event" ||
        !member ||
        !(await workspaceRole(ctx, workspace, member))
      )
        throw new Error("Choose a current member for the Event.");
    }
    await ctx.db.patch("items", item._id, {
      dueDate,
      startsAt,
      endsAt,
      eventMemberId: args.eventMemberId,
      updatedAt: Date.now(),
    });
    await recordActivity(
      ctx,
      workspace._id,
      "Changed deadline",
      profile._id,
      item._id,
    );
  },
});
