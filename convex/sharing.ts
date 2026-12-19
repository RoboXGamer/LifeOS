import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  mutation,
  query,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server";
import {
  requireSharedWorkspace,
  requireWorkspaceOwner,
  workspaceRole,
} from "./lib/auth";
import { recordActivity, todayInTimezone } from "./lib/collaboration";
import { itemWithTags, setItemTags } from "./items";
import { addDateDays } from "./lib/recurrence";
import { cleanName } from "./lib/validation";
import { queueAutomationEvent } from "./lib/automationEvents";

const selection = {
  workspaceId: v.id("workspaces"),
  sourceWorkspaceId: v.id("workspaces"),
  itemIds: v.optional(v.array(v.id("items"))),
  sourceAreaId: v.optional(v.id("areas")),
  sourceTagId: v.optional(v.id("tags")),
  includeChildren: v.boolean(),
  includeDescription: v.boolean(),
  includeDate: v.boolean(),
};

async function selectedTasks(
  ctx: QueryCtx | MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    sourceWorkspaceId: Id<"workspaces">;
    itemIds?: Id<"items">[];
    sourceAreaId?: Id<"areas">;
    sourceTagId?: Id<"tags">;
    includeChildren: boolean;
  },
) {
  const { profile, workspace } = await requireSharedWorkspace(
    ctx,
    args.workspaceId,
  );
  const { workspace: source } = await requireWorkspaceOwner(
    ctx,
    args.sourceWorkspaceId,
  );
  if (source.shared || source.archived)
    throw new Error("Choose an active private Workspace.");
  if (
    [args.sourceAreaId, args.sourceTagId, args.itemIds?.length].filter(Boolean)
      .length !== 1
  )
    throw new Error("Choose Tasks, one Area, or one tag.");
  if ((args.itemIds?.length ?? 0) > 50)
    throw new Error("Select up to 50 Tasks.");
  let candidates: (Doc<"items"> | null)[];
  if (args.sourceAreaId) {
    const area = await ctx.db.get("areas", args.sourceAreaId);
    if (!area || area.workspaceId !== source._id || area.archived)
      throw new Error("Choose an active personal Area.");
    candidates = await ctx.db
      .query("items")
      .withIndex("by_workspaceId_and_areaId", (q) =>
        q.eq("workspaceId", source._id).eq("areaId", area._id),
      )
      .take(501);
  } else if (args.sourceTagId) {
    const tag = await ctx.db.get("tags", args.sourceTagId);
    if (!tag || tag.workspaceId !== source._id)
      throw new Error("Choose a personal tag.");
    const links = await ctx.db
      .query("itemTags")
      .withIndex("by_workspaceId_and_tagId", (q) =>
        q.eq("workspaceId", source._id).eq("tagId", tag._id),
      )
      .take(501);
    candidates = await Promise.all(
      links.map((link) => ctx.db.get("items", link.itemId)),
    );
  } else {
    candidates = await Promise.all(
      [...new Set(args.itemIds ?? [])].map((id) => ctx.db.get("items", id)),
    );
  }
  const items = new Map<Id<"items">, Doc<"items">>();
  for (const item of candidates) {
    const allowed =
      item &&
      item.workspaceId === source._id &&
      item.type === "Task" &&
      !item.archived &&
      (!item.areaId ||
        (await ctx.db.get("areas", item.areaId))?.archived === false);
    if (!allowed) {
      if (!args.sourceAreaId && !args.sourceTagId)
        throw new Error("Select active personal Tasks.");
      continue;
    }
    items.set(item._id, item);
    if (args.includeChildren && !item.parentId) {
      const children = await ctx.db
        .query("items")
        .withIndex("by_parentId", (q) => q.eq("parentId", item._id))
        .take(501);
      for (const child of children) {
        if (
          child.workspaceId === source._id &&
          child.type === "Task" &&
          !child.archived
        )
          items.set(child._id, child);
      }
    }
  }
  if (items.size === 0 || items.size > 50)
    throw new Error("Choose between 1 and 50 active Tasks.");
  return {
    profile,
    workspace,
    items: [...items.values()].sort(
      (a, b) => Number(!!a.parentId) - Number(!!b.parentId),
    ),
  };
}

async function previewSelection(
  ctx: QueryCtx | MutationCtx,
  args: Parameters<typeof selectedTasks>[1] & {
    includeDescription: boolean;
    includeDate: boolean;
  },
) {
  const result = await selectedTasks(ctx, args);
  const destination = await ctx.db
    .query("items")
    .withIndex("by_workspaceId_and_archived", (q) =>
      q.eq("workspaceId", args.workspaceId).eq("archived", false),
    )
    .take(500);
  const titles = new Set(destination.map((item) => item.title.toLowerCase()));
  const entries = result.items.map((item) => ({
    id: item._id,
    title: item.title,
    description: args.includeDescription ? item.description : undefined,
    dueDate: args.includeDate ? item.dueDate : undefined,
    duplicate: titles.has(item.title.toLowerCase()),
    updatedAt: item.updatedAt,
  }));
  return { ...result, entries };
}

export const preview = query({
  args: selection,
  handler: async (ctx, args) => (await previewSelection(ctx, args)).entries,
});

export const apply = mutation({
  args: {
    ...selection,
    requestId: v.string(),
    mode: v.union(v.literal("copy"), v.literal("move"), v.literal("link")),
    destinationAreaId: v.optional(v.id("areas")),
    includeTags: v.boolean(),
    allowDuplicates: v.boolean(),
    confirmed: v.array(v.object({ id: v.id("items"), updatedAt: v.number() })),
  },
  handler: async (ctx, args) => {
    const access = await requireSharedWorkspace(ctx, args.workspaceId);
    const requestId = cleanName(args.requestId, "Request ID");
    const prior = await ctx.db
      .query("taskTransfers")
      .withIndex("by_workspaceId_and_profileId_and_requestId", (q) =>
        q
          .eq("workspaceId", args.workspaceId)
          .eq("profileId", access.profile._id)
          .eq("requestId", requestId),
      )
      .unique();
    if (prior) {
      if (prior.mode !== args.mode)
        throw new Error("Preview again before changing a transfer.");
      return;
    }
    const { workspace, profile, items, entries } = await previewSelection(
      ctx,
      args,
    );
    if (
      entries.length !== args.confirmed.length ||
      entries.some(
        (row, i) =>
          row.id !== args.confirmed[i]?.id ||
          row.updatedAt !== args.confirmed[i]?.updatedAt,
      )
    ) {
      throw new Error("The Tasks changed. Review the preview again.");
    }
    if (args.mode === "link") {
      const existing = await ctx.db
        .query("itemShares")
        .withIndex("by_workspaceId_and_profileId", (q) =>
          q.eq("workspaceId", workspace._id).eq("profileId", profile._id),
        )
        .collect();
      if (
        existing.length +
          items.filter(
            (item) => !existing.some((row) => row.sourceItemId === item._id),
          ).length >
        100
      )
        throw new Error("Linked Task limit reached.");
      for (const item of items) {
        const share = existing.find((row) => row.sourceItemId === item._id);
        const fields = {
          includeDescription: args.includeDescription,
          includeDate: args.includeDate,
        };
        if (share) await ctx.db.patch("itemShares", share._id, fields);
        else
          await ctx.db.insert("itemShares", {
            workspaceId: workspace._id,
            profileId: profile._id,
            sourceItemId: item._id,
            ...fields,
          });
      }
      await recordActivity(
        ctx,
        workspace._id,
        "Shared personal Tasks",
        profile._id,
      );
      await ctx.db.insert("taskTransfers", {
        workspaceId: workspace._id,
        profileId: profile._id,
        requestId,
        mode: args.mode,
      });
      return;
    }
    if (!args.allowDuplicates && entries.some((row) => row.duplicate))
      throw new Error("Review the potential duplicates.");
    const area = args.destinationAreaId
      ? await ctx.db.get("areas", args.destinationAreaId)
      : null;
    if (
      args.destinationAreaId &&
      (!area || area.workspaceId !== workspace._id || area.archived)
    )
      throw new Error("Choose an active destination Area.");
    const itemCount = (
      await ctx.db
        .query("items")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))
        .take(500)
    ).length;
    if (itemCount + items.length > 500)
      throw new Error("Destination Workspace is full.");
    const mapped = new Map<Id<"items">, Id<"items">>();
    const now = Date.now();
    for (const item of items) {
      const tags =
        args.includeTags || args.mode === "move"
          ? (await itemWithTags(ctx, item)).tags
          : [];
      if (
        args.mode === "move" &&
        ((!args.includeDescription && !!item.description) ||
          (!args.includeDate && !!item.dueDate) ||
          (!args.includeTags && tags.length))
      ) {
        throw new Error(
          "A Move preserves descriptions, dates, and tags. Include those fields or use Copy.",
        );
      }
      const itemId = await ctx.db.insert("items", {
        workspaceId: workspace._id,
        title: item.title,
        type: "Task",
        status: "Todo",
        sharedCompletion: "all",
        description: args.includeDescription ? item.description : undefined,
        dueDate: args.includeDate ? item.dueDate : undefined,
        priority: item.priority,
        areaId: area?._id ?? null,
        parentId: item.parentId ? (mapped.get(item.parentId) ?? null) : null,
        archived: false,
        createdAt: now,
        updatedAt: now,
      });
      mapped.set(item._id, itemId);
      if (args.includeTags) await setItemTags(ctx, itemId, workspace._id, tags);
      await queueAutomationEvent(
        ctx,
        workspace._id,
        "created",
        `created:${itemId}`,
        { itemId },
      );
    }
    if (args.mode === "move") {
      for (const item of items) {
        const children = await ctx.db
          .query("items")
          .withIndex("by_parentId", (q) => q.eq("parentId", item._id))
          .collect();
        for (const child of children)
          if (!mapped.has(child._id)) {
            await ctx.db.patch("items", child._id, {
              parentId: null,
              updatedAt: now,
            });
          }
        const links = await ctx.db
          .query("itemTags")
          .withIndex("by_itemId", (q) => q.eq("itemId", item._id))
          .collect();
        for (const link of links) await ctx.db.delete("itemTags", link._id);
        const shares = await ctx.db
          .query("itemShares")
          .withIndex("by_sourceItemId", (q) => q.eq("sourceItemId", item._id))
          .collect();
        for (const share of shares)
          await ctx.db.delete("itemShares", share._id);
        await ctx.db.delete("items", item._id);
        await ctx.scheduler.runAfter(0, internal.maintenance.deletedItems, {
          itemIds: [item._id],
        });
      }
    }
    await recordActivity(
      ctx,
      workspace._id,
      args.mode === "move"
        ? "Moved Tasks into the Workspace"
        : "Copied Tasks into the Workspace",
      profile._id,
    );
    await ctx.db.insert("taskTransfers", {
      workspaceId: workspace._id,
      profileId: profile._id,
      requestId,
      mode: args.mode,
    });
  },
});

export const links = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const { workspace, profile } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    const grants = await ctx.db
      .query("itemShares")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id),
      )
      .take(500);
    const result = await Promise.all(
      grants.map(async (share) => {
        const [item, sharer] = await Promise.all([
          ctx.db.get("items", share.sourceItemId),
          ctx.db.get("profiles", share.profileId),
        ]);
        if (!sharer || !(await workspaceRole(ctx, workspace, sharer)))
          return null;
        const source =
          item && (await ctx.db.get("workspaces", item.workspaceId));
        if (
          !item ||
          item.archived ||
          item.type !== "Task" ||
          !source ||
          source.ownerId !== sharer._id ||
          source.shared ||
          source.archived ||
          (item.areaId &&
            (await ctx.db.get("areas", item.areaId))?.archived !== false)
        )
          return null;
        return {
          id: share._id,
          title: item.title,
          by: sharer.username ?? "Member",
          mine: sharer._id === profile._id,
          description: share.includeDescription ? item.description : undefined,
          dueDate: share.includeDate ? item.dueDate : undefined,
        };
      }),
    );
    return result.filter((row) => row !== null);
  },
});

export const unlink = mutation({
  args: { workspaceId: v.id("workspaces"), shareId: v.id("itemShares") },
  handler: async (ctx, args) => {
    const { profile, role } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    const share = await ctx.db.get("itemShares", args.shareId);
    if (
      !share ||
      share.workspaceId !== args.workspaceId ||
      (share.profileId !== profile._id && role !== "owner")
    )
      throw new Error("Share not found.");
    await ctx.db.delete("itemShares", share._id);
    await recordActivity(ctx, args.workspaceId, "Ended sharing", profile._id);
  },
});

export const setProgressGrant = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    sourceWorkspaceId: v.optional(v.id("workspaces")),
    shareHistory: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { profile, workspace } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    const current = await ctx.db
      .query("progressGrants")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id).eq("profileId", profile._id),
      )
      .unique();
    if (!args.sourceWorkspaceId) {
      if (current) {
        await ctx.db.delete("progressGrants", current._id);
        await recordActivity(ctx, workspace._id, "Ended sharing", profile._id);
      }
      return;
    }
    const { workspace: source } = await requireWorkspaceOwner(
      ctx,
      args.sourceWorkspaceId,
    );
    if (source.shared || source.archived)
      throw new Error("Choose a private Workspace.");
    const fields = {
      sourceWorkspaceId: source._id,
      shareHistory: !!args.shareHistory,
    };
    if (current) await ctx.db.patch("progressGrants", current._id, fields);
    else
      await ctx.db.insert("progressGrants", {
        workspaceId: workspace._id,
        profileId: profile._id,
        ...fields,
      });
  },
});

export const progress = query({
  args: {
    workspaceId: v.id("workspaces"),
    period: v.union(
      v.literal("day"),
      v.literal("week"),
      v.literal("month"),
      v.literal("all"),
    ),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    const { workspace, profile } = await requireSharedWorkspace(
      ctx,
      args.workspaceId,
    );
    const date = todayInTimezone(args.now, workspace.timezone ?? "UTC");
    const weekStart = new Date(date + "T00:00:00.000Z");
    weekStart.setUTCDate(
      weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7),
    );
    const weekEnd = new Date(weekStart);
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
    const matches = (dueDate?: string) => {
      if (args.period === "all") return true;
      if (!dueDate) return false;
      if (args.period === "day") return dueDate === date;
      if (args.period === "month") return dueDate.startsWith(date.slice(0, 7));
      return (
        dueDate >= weekStart.toISOString().slice(0, 10) &&
        dueDate < weekEnd.toISOString().slice(0, 10)
      );
    };
    const grants = await ctx.db
      .query("progressGrants")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id),
      )
      .take(50);
    const summaries = await Promise.all(
      grants.map(async (grant) => {
        const [source, member] = await Promise.all([
          ctx.db.get("workspaces", grant.sourceWorkspaceId),
          ctx.db.get("profiles", grant.profileId),
        ]);
        if (
          !source ||
          source.shared ||
          source.archived ||
          source.ownerId !== grant.profileId ||
          !member ||
          !(await workspaceRole(ctx, workspace, member))
        )
          return null;
        const [items, areas] = await Promise.all([
          ctx.db
            .query("items")
            .withIndex("by_workspaceId_and_archived", (q) =>
              q.eq("workspaceId", source._id).eq("archived", false),
            )
            .take(500),
          ctx.db
            .query("areas")
            .withIndex("by_workspaceId_and_archived", (q) =>
              q.eq("workspaceId", source._id).eq("archived", false),
            )
            .take(100),
        ]);
        const ids = new Set(areas.map((area) => area._id));
        const tasks = items.filter(
          (item) =>
            item.type === "Task" &&
            (!item.areaId || ids.has(item.areaId)) &&
            matches(item.dueDate),
        );
        const done = tasks.filter((item) => item.status === "Done").length;
        return {
          profileId: member._id,
          name: member.username ?? "Member",
          total: tasks.length,
          done,
          ownSource: member._id === profile._id ? source._id : undefined,
          ownHistory:
            member._id === profile._id ? !!grant.shareHistory : undefined,
        };
      }),
    );
    return summaries.filter((row) => row !== null);
  },
});

export const history = query({
  args: { workspaceId: v.id("workspaces"), now: v.number() },
  handler: async (ctx, args) => {
    const { workspace } = await requireSharedWorkspace(ctx, args.workspaceId);
    const timezone = workspace.timezone ?? "UTC";
    const today = todayInTimezone(args.now, timezone);
    const from = addDateDays(today, -13);
    const grants = await ctx.db
      .query("progressGrants")
      .withIndex("by_workspaceId_and_profileId", (q) =>
        q.eq("workspaceId", workspace._id),
      )
      .take(50);
    const summaries = await Promise.all(
      grants
        .filter((grant) => grant.shareHistory)
        .map(async (grant) => {
          const [source, member] = await Promise.all([
            ctx.db.get("workspaces", grant.sourceWorkspaceId),
            ctx.db.get("profiles", grant.profileId),
          ]);
          if (
            !source ||
            source.shared ||
            source.archived ||
            source.ownerId !== grant.profileId ||
            !member ||
            !(await workspaceRole(ctx, workspace, member))
          )
            return null;
          const events = await ctx.db
            .query("completionEvents")
            .withIndex("by_workspaceId_and_at", (q) =>
              q
                .eq("workspaceId", source._id)
                .gte("at", Date.parse(from) - 86400000)
                .lte("at", Math.min(args.now, Date.now())),
            )
            .order("desc")
            .take(500);
          const days = new Map<string, Set<Id<"items">>>();
          for (const entry of events) {
            if (!entry.done) continue;
            const date = todayInTimezone(entry.at, timezone);
            if (date < from || date > today) continue;
            const ids = days.get(date) ?? new Set<Id<"items">>();
            ids.add(entry.itemId);
            days.set(date, ids);
          }
          return {
            profileId: member._id,
            name: member.username ?? "Member",
            limited: events.length === 500,
            days: [...days].map(([date, ids]) => ({ date, count: ids.size })),
          };
        }),
    );
    return summaries.filter((row) => row !== null);
  },
});
