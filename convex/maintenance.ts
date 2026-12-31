import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

export const deletedWorkspace = internalMutation({
  args: { workspaceId: v.id("workspaces"), stage: v.number() },
  handler: async (ctx, { workspaceId, stage }) => {
    if (await ctx.db.get("workspaces", workspaceId)) return;
    const batch = 40;
    const tables = [
      () =>
        ctx.db
          .query("workspaceMembers")
          .withIndex("by_workspaceId_and_profileId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("workspaceInvites")
          .withIndex("by_workspaceId_and_profileId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("taskAssignments")
          .withIndex("by_workspaceId_and_profileId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("workspaceActivity")
          .withIndex("by_workspaceId_and_at", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("progressGrants")
          .withIndex("by_workspaceId_and_profileId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("progressGrants")
          .withIndex("by_sourceWorkspaceId", (q) =>
            q.eq("sourceWorkspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("itemShares")
          .withIndex("by_workspaceId_and_profileId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("taskTransfers")
          .withIndex("by_workspaceId_and_profileId_and_requestId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("workspaceComments")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("focusSessions")
          .withIndex("by_workspaceId_and_startsAt", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("focusParticipants")
          .withIndex("by_workspaceId_and_profileId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("goals")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("habits")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("goalActivities")
          .withIndex("by_workspaceId_and_date", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("activityRevisions")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("habitDayMarks")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("completionEvents")
          .withIndex("by_workspaceId_and_at", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("recurrenceSchedules")
          .withIndex("by_workspaceId_and_itemId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("recurrenceOccurrences")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("automationRules")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("automationRuns")
          .withIndex("by_workspaceId_and_at", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      () =>
        ctx.db
          .query("itemRevisions")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      // Append stages so in-flight scheduled jobs keep their meaning.
      () =>
        ctx.db
          .query("itemTags")
          .withIndex("by_workspaceId_and_itemId", (q) =>
            q.eq("workspaceId", workspaceId),
          )
          .take(batch),
      // Also support guest discard, where the Workspace is detached immediately.
      () =>
        ctx.db
          .query("items")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("areas")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
      () =>
        ctx.db
          .query("tags")
          .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
          .take(batch),
    ];
    const rows = await tables[stage]?.();
    if (!rows) return;
    for (const row of rows) {
      if ("profileId" in row && "role" in row && "joinedAt" in row) {
        const profile = await ctx.db.get("profiles", row.profileId);
        if (profile?.activeWorkspaceId === workspaceId)
          await ctx.db.patch("profiles", profile._id, {
            activeWorkspaceId: undefined,
          });
      }
      await ctx.db.delete(row._id);
    }
    const next = rows.length === batch ? stage : stage + 1;
    if (next < tables.length)
      await ctx.scheduler.runAfter(0, internal.maintenance.deletedWorkspace, {
        workspaceId,
        stage: next,
      });
  },
});

export const deletedItems = internalMutation({
  args: { itemIds: v.array(v.id("items")) },
  handler: async (ctx, { itemIds }) => {
    const next = itemIds.slice(10);
    for (const itemId of itemIds.slice(0, 10)) {
      if (await ctx.db.get("items", itemId)) continue;
      const batches = await Promise.all([
        ctx.db
          .query("itemTags")
          .withIndex("by_itemId", (q) => q.eq("itemId", itemId))
          .take(25),
        ctx.db
          .query("itemRevisions")
          .withIndex("by_itemId", (q) => q.eq("itemId", itemId))
          .take(25),
        ctx.db
          .query("workspaceComments")
          .withIndex("by_itemId_and_createdAt", (q) => q.eq("itemId", itemId))
          .take(25),
        ctx.db
          .query("taskAssignments")
          .withIndex("by_itemId", (q) => q.eq("itemId", itemId))
          .take(25),
        ctx.db
          .query("itemShares")
          .withIndex("by_sourceItemId", (q) => q.eq("sourceItemId", itemId))
          .take(25),
      ]);
      for (const row of batches.flat()) await ctx.db.delete(row._id);
      if (batches.some((rows) => rows.length === 25)) next.push(itemId);
    }
    if (next.length)
      await ctx.scheduler.runAfter(0, internal.maintenance.deletedItems, {
        itemIds: next,
      });
  },
});
