import { v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import {
  findWorkspaceAccess,
  requireProfile,
  requireWorkspaceAccess,
  requireWorkspaceOwner,
  requireAreaOwner,
} from "./lib/auth";
import {
  cleanColor,
  cleanDescription,
  cleanIcon,
  cleanName,
} from "./lib/validation";
import { areaDoc, boardLane } from "./lib/validators";
import { defaults } from "./lib/board";

export const configureBoard = mutation({
  args: {
    areaId: v.id("areas"),
    revision: v.number(),
    lanes: v.array(boardLane),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { area, workspace } = await requireAreaOwner(ctx, args.areaId);
    if (area.archived || workspace.archived || workspace.shared)
      throw new Error("Choose an active personal Area.");
    if ((area.board?.revision ?? 0) !== args.revision)
      throw new Error("Board changed. Reopen lane settings.");
    const lanes = args.lanes.map((l) => ({
      ...l,
      name: cleanName(l.name, "Lane name"),
    }));
    if (
      lanes.length > 24 ||
      lanes.some(
        (lane, index) =>
          lane.id === "lane-backlog1" &&
          (index !== 0 || lane.status !== "Todo"),
      ) ||
      new Set(lanes.map((l) => l.id)).size !== lanes.length ||
      new Set(lanes.map((l) => l.name.toLowerCase())).size !== lanes.length ||
      defaults.some(
        (d) => !lanes.some((l) => l.id === d.id && l.status === d.status),
      ) ||
      lanes.some(
        (l) =>
          !defaults.some((d) => d.id === l.id) &&
          !/^lane-[\w-]{8,50}$/.test(l.id),
      )
    )
      throw new Error(
        "Keep all three default lanes and use unique names (24 lanes maximum).",
      );
    const changed = (area.board?.lanes ?? []).filter(
      (old) => !lanes.some((l) => l.id === old.id && l.status === old.status),
    );
    if (changed.length) {
      const tasks = await ctx.db
        .query("items")
        .withIndex("by_workspaceId_and_areaId", (q) =>
          q.eq("workspaceId", workspace._id).eq("areaId", area._id),
        )
        .collect();
      for (const item of tasks) {
        if (
          !item.boardLaneId ||
          !changed.some((l) => l.id === item.boardLaneId)
        )
          continue;
        if (lanes.some((l) => l.id === item.boardLaneId))
          throw new Error(
            "Move tasks out before changing what a lane counts as.",
          );
        await ctx.db.patch("items", item._id, {
          boardLaneId: undefined,
          updatedAt: Date.now(),
        });
      }
    }
    await ctx.db.patch("areas", area._id, {
      board: {
        lanes,
        order: area.board?.order ?? [],
        revision: args.revision + 1,
      },
    });
    return null;
  },
});

const areaFields = {
  name: v.string(),
  description: v.optional(v.string()),
  icon: v.string(),
  color: v.string(),
};

export const list = query({
  args: { workspaceId: v.id("workspaces") },
  returns: v.array(areaDoc),
  handler: async (ctx, args) => {
    if (!(await findWorkspaceAccess(ctx, args.workspaceId))) return [];
    return await ctx.db
      .query("areas")
      .withIndex("by_workspaceId_and_archived", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("archived", false),
      )
      .take(100);
  },
});

export const listArchived = query({
  args: { workspaceId: v.id("workspaces") },
  returns: v.array(areaDoc),
  handler: async (ctx, args) => {
    if (!(await findWorkspaceAccess(ctx, args.workspaceId))) return [];
    return await ctx.db
      .query("areas")
      .withIndex("by_workspaceId_and_archived", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("archived", true),
      )
      .take(100);
  },
});

export const get = query({
  args: { areaId: v.id("areas") },
  returns: v.union(areaDoc, v.null()),
  handler: async (ctx, args) => {
    const area = await ctx.db.get("areas", args.areaId);
    if (!area) return null;
    if (!(await findWorkspaceAccess(ctx, area.workspaceId))) return null;
    return area;
  },
});

export const create = mutation({
  args: { workspaceId: v.id("workspaces"), ...areaFields },
  returns: v.id("areas"),
  handler: async (ctx, args) => {
    const { workspace } = await requireWorkspaceAccess(ctx, args.workspaceId);
    if (workspace.archived) throw new Error("Restore the Workspace first.");
    const existing = await ctx.db
      .query("areas")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
      .take(101);
    if (existing.length >= 100) {
      throw new Error("A Workspace can have at most 100 Areas.");
    }
    const now = Date.now();
    return await ctx.db.insert("areas", {
      workspaceId: args.workspaceId,
      name: cleanName(args.name, "Area name"),
      description: cleanDescription(args.description),
      icon: cleanIcon(args.icon),
      color: cleanColor(args.color),
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    areaId: v.id("areas"),
    expectedUpdatedAt: v.number(),
    ...areaFields,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const area = await ctx.db.get("areas", args.areaId);
    if (!area) throw new Error("Area not found.");
    const { workspace } = await requireWorkspaceAccess(ctx, area.workspaceId);
    if (workspace.archived || area.archived)
      throw new Error("Restore the Area first.");
    if (area.updatedAt !== args.expectedUpdatedAt) {
      throw new Error("This Area changed elsewhere. Reopen it and try again.");
    }
    await ctx.db.patch("areas", area._id, {
      name: cleanName(args.name, "Area name"),
      description: cleanDescription(args.description),
      icon: cleanIcon(args.icon),
      color: cleanColor(args.color),
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const setArchived = mutation({
  args: { areaId: v.id("areas"), archived: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const area = await ctx.db.get("areas", args.areaId);
    if (!area) throw new Error("Area not found.");
    await requireWorkspaceOwner(ctx, area.workspaceId);
    await ctx.db.patch("areas", area._id, {
      archived: args.archived,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const removalImpact = query({
  args: { areaId: v.id("areas") },
  returns: v.object({ itemCount: v.number(), tooLarge: v.boolean() }),
  handler: async (ctx, args) => {
    await requireProfile(ctx);
    const area = await ctx.db.get("areas", args.areaId);
    if (!area) return { itemCount: 0, tooLarge: false };
    await requireWorkspaceOwner(ctx, area.workspaceId);
    const items = await ctx.db
      .query("items")
      .withIndex("by_workspaceId_and_areaId", (q) =>
        q.eq("workspaceId", area.workspaceId).eq("areaId", area._id),
      )
      .take(501);
    return { itemCount: items.length, tooLarge: items.length > 500 };
  },
});

export const remove = mutation({
  args: { areaId: v.id("areas"), confirmation: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const area = await ctx.db.get("areas", args.areaId);
    if (!area) throw new Error("Area not found.");
    await requireWorkspaceOwner(ctx, area.workspaceId);
    if (!area.archived)
      throw new Error("Archive this Area before deleting it.");
    if (args.confirmation.trim() !== area.name) {
      throw new Error("Type the Area name exactly to confirm deletion.");
    }

    const items = await ctx.db
      .query("items")
      .withIndex("by_workspaceId_and_areaId", (q) =>
        q.eq("workspaceId", area.workspaceId).eq("areaId", area._id),
      )
      .take(501);
    if (items.length > 500) {
      throw new Error("This Area is too large for immediate deletion.");
    }
    for (const item of items) {
      if (items.length <= 10) {
        const links = await ctx.db
          .query("itemTags")
          .withIndex("by_itemId", (q) => q.eq("itemId", item._id))
          .take(100);
        for (const link of links) await ctx.db.delete("itemTags", link._id);
      }
      await ctx.db.delete("items", item._id);
    }
    await ctx.db.delete("areas", area._id);
    if (items.length)
      await ctx.scheduler.runAfter(0, internal.maintenance.deletedItems, {
        itemIds: items.map((item) => item._id),
      });
    return null;
  },
});

export const review = mutation({
  args: {
    areaId: v.id("areas"),
    choice: v.union(
      v.literal(7),
      v.literal(14),
      v.literal(30),
      v.literal("check"),
      v.literal("pause"),
      v.literal("resume"),
      v.literal("off"),
    ),
    expectedUpdatedAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { area, workspace } = await requireAreaOwner(ctx, args.areaId);
    if (area.archived || workspace.shared || workspace.archived)
      throw Error("Choose an active personal Area.");
    if (area.updatedAt !== args.expectedUpdatedAt)
      throw Error("Area changed. Review the new settings and try again.");
    const now = Date.now();
    const previous = area.checkIn;
    const { choice } = args;
    const days = typeof choice === "number" ? choice : previous?.days;
    if (!days) throw Error("Set a check-in interval first.");
    const checkIn =
      choice === "off"
        ? undefined
        : {
            days,
            lastAt: choice === "check" ? now : previous?.lastAt,
            paused: choice === "pause",
            nextAt:
              choice === "pause" && previous
                ? previous.nextAt
                : now + days * 86_400_000,
          };
    await ctx.db.patch("areas", area._id, { checkIn, updatedAt: now });
    return null;
  },
});
