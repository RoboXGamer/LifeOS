import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import {
  requireWorkspaceAccess,
  requireWorkspaceManager,
  workspaceRole,
} from "./lib/auth";
import { recordActivity, todayInTimezone } from "./lib/collaboration";
import { cleanName, cleanTagName, cleanTitle } from "./lib/validation";
import { itemStatus, itemType } from "./lib/validators";
import { matchesAutomation } from "./lib/automationEvents";

const scope = { workspaceId: v.id("workspaces") };
const trigger = v.union(
  v.literal("scheduled"),
  v.literal("created"),
  v.literal("completed"),
  v.literal("due"),
  v.literal("inactive"),
  v.literal("goal"),
  v.literal("habit"),
);
const action = v.union(
  v.literal("reminder"),
  v.literal("task"),
  v.literal("priority"),
);
const day = 86400000;

export const list = query({
  args: scope,
  handler: async (ctx, args) => {
    await requireWorkspaceAccess(ctx, args.workspaceId);
    const [rules, runs] = await Promise.all([
      ctx.db
        .query("automationRules")
        .withIndex("by_workspaceId", (q) =>
          q.eq("workspaceId", args.workspaceId),
        )
        .take(30),
      ctx.db
        .query("automationRuns")
        .withIndex("by_workspaceId_and_at", (q) =>
          q.eq("workspaceId", args.workspaceId),
        )
        .order("desc")
        .take(35),
    ]);
    return { rules, runs: runs.map(({ eventKey, ...run }) => run) };
  },
});

export const save = mutation({
  args: {
    ...scope,
    id: v.optional(v.id("automationRules")),
    name: v.string(),
    trigger,
    action,
    title: v.string(),
    interval: v.number(),
    areaId: v.optional(v.id("areas")),
    typeFilter: v.optional(itemType),
    statusFilter: v.optional(itemStatus),
    tagFilters: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const { workspace, role, profile } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    requireWorkspaceManager(role);
    if (workspace.archived) throw new Error("Restore the Workspace first.");
    if (
      !Number.isInteger(args.interval) ||
      args.interval < 1 ||
      args.interval > 365
    )
      throw new Error("Choose a 1 to 365 day interval.");
    if ((args.tagFilters?.length ?? 0) > 10)
      throw new Error("Choose up to ten tag filters.");
    const itemTrigger = ["created", "completed", "due", "inactive"].includes(
      args.trigger,
    );
    if (
      !itemTrigger &&
      (args.typeFilter || args.statusFilter || args.tagFilters?.length)
    )
      throw new Error("Item filters require an Item trigger.");
    if (
      args.action === "priority" &&
      !["created", "completed", "due", "inactive"].includes(args.trigger)
    )
      throw new Error("This action requires an Item trigger.");
    if (args.areaId) {
      const area = await ctx.db.get("areas", args.areaId);
      if (!area || area.workspaceId !== workspace._id || area.archived)
        throw new Error("Choose an active Workspace Area.");
    }
    const current = args.id
      ? await ctx.db.get("automationRules", args.id)
      : null;
    if (args.id && (!current || current.workspaceId !== workspace._id))
      throw new Error("Automation not found.");
    const fields = {
      name: cleanName(args.name, "Rule name"),
      title: cleanTitle(args.title),
      trigger: args.trigger,
      action: args.action,
      interval: args.interval,
      areaId: args.areaId,
      typeFilter: args.typeFilter,
      statusFilter: args.statusFilter,
      tagFilters: args.tagFilters?.map(
        (tag) => cleanTagName(tag).normalizedName,
      ),
    };
    if (current) {
      await ctx.db.patch("automationRules", current._id, {
        ...fields,
        ownerId: profile._id,
        enabled: false,
        nextRunAt: undefined,
      });
      await cancelQueued(ctx, current);
      return current._id;
    }
    const rules = await ctx.db
      .query("automationRules")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))
      .take(30);
    if (rules.length >= 30) throw new Error("Automation limit reached.");
    return await ctx.db.insert("automationRules", {
      ...fields,
      workspaceId: workspace._id,
      ownerId: profile._id,
      enabled: false,
    });
  },
});

async function cancelQueued(ctx: MutationCtx, rule: Doc<"automationRules">) {
  const records = await ctx.db
    .query("automationRuns")
    .withIndex("by_ruleId_and_eventKey", (q) => q.eq("ruleId", rule._id))
    .filter((q) => q.eq(q.field("state"), "queued"))
    .collect();
  for (const row of records)
    await ctx.db.patch("automationRuns", row._id, { state: "cancelled" });
}

export const enable = mutation({
  args: { ...scope, ruleId: v.id("automationRules"), enabled: v.boolean() },
  handler: async (ctx, args) => {
    const { workspace, role, profile } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    requireWorkspaceManager(role);
    const rule = await ctx.db.get("automationRules", args.ruleId);
    if (!rule || rule.workspaceId !== workspace._id || workspace.archived)
      throw new Error("Automation not found.");
    const scheduled = ["scheduled", "due", "inactive"].includes(rule.trigger);
    await ctx.db.patch("automationRules", rule._id, {
      enabled: args.enabled,
      ownerId: profile._id,
      nextRunAt: args.enabled && scheduled ? Date.now() : undefined,
    });
    if (!args.enabled) await cancelQueued(ctx, rule);
  },
});

export const remove = mutation({
  args: { ...scope, ruleId: v.id("automationRules") },
  handler: async (ctx, args) => {
    const { workspace, role } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    requireWorkspaceManager(role);
    const rule = await ctx.db.get("automationRules", args.ruleId);
    if (!rule || rule.workspaceId !== workspace._id || workspace.archived)
      throw new Error("Automation not found.");
    await cancelQueued(ctx, rule);
    await ctx.db.delete("automationRules", rule._id);
  },
});

export const retry = mutation({
  args: { ...scope, runId: v.id("automationRuns") },
  handler: async (ctx, args) => {
    const { workspace, role } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    requireWorkspaceManager(role);
    const run = await ctx.db.get("automationRuns", args.runId);
    const rule = run && (await ctx.db.get("automationRules", run.ruleId));
    if (
      !run ||
      run.workspaceId !== workspace._id ||
      run.state !== "failed" ||
      !rule?.enabled ||
      workspace.archived
    )
      throw new Error("This run cannot be retried.");
    await ctx.db.patch("automationRuns", run._id, {
      state: "queued",
      attempts: 0,
      nextAttempt: Date.now(),
      error: undefined,
    });
  },
});

async function eligibleWorkspace(
  ctx: MutationCtx,
  rule: Doc<"automationRules">,
) {
  const [workspace, profile] = await Promise.all([
    ctx.db.get("workspaces", rule.workspaceId),
    ctx.db.get("profiles", rule.ownerId),
  ]);
  if (!workspace || workspace.archived || !profile) return null;
  const role = await workspaceRole(ctx, workspace, profile);
  return role === "owner" || role === "manager" ? workspace : null;
}

async function enqueue(
  ctx: MutationCtx,
  rule: Doc<"automationRules">,
  eventKey: string,
  now: number,
  itemId?: Id<"items">,
) {
  if (
    await ctx.db
      .query("automationRuns")
      .withIndex("by_ruleId_and_eventKey", (q) =>
        q.eq("ruleId", rule._id).eq("eventKey", eventKey),
      )
      .unique()
  )
    return;
  await ctx.db.insert("automationRuns", {
    workspaceId: rule.workspaceId,
    ruleId: rule._id,
    eventKey,
    itemId,
    state: "queued",
    attempts: 0,
    nextAttempt: now,
    at: now,
  });
}

export const collect = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rules = await ctx.db
      .query("automationRules")
      .withIndex("by_enabled_and_nextRunAt", (q) =>
        q.eq("enabled", true).gt("nextRunAt", undefined).lte("nextRunAt", now),
      )
      .take(2);
    for (const rule of rules) {
      const workspace = await eligibleWorkspace(ctx, rule);
      if (!workspace) {
        await ctx.db.patch("automationRules", rule._id, {
          enabled: false,
          nextRunAt: undefined,
        });
        continue;
      }
      const date = todayInTimezone(now, workspace.timezone ?? "UTC");
      if (rule.trigger === "scheduled") {
        await enqueue(ctx, rule, `scheduled:${date}`, now);
        await ctx.db.patch("automationRules", rule._id, {
          nextRunAt: now + rule.interval * day,
        });
        continue;
      }
      const [items, areas] = await Promise.all([
        ctx.db
          .query("items")
          .withIndex("by_workspaceId_and_archived", (q) =>
            q.eq("workspaceId", workspace._id).eq("archived", false),
          )
          .take(500),
        ctx.db
          .query("areas")
          .withIndex("by_workspaceId_and_archived", (q) =>
            q.eq("workspaceId", workspace._id).eq("archived", false),
          )
          .take(100),
      ]);
      const active = new Set(areas.map((area) => area._id));
      for (const item of items) {
        if (
          item.automationGenerated ||
          item.type !== "Task" ||
          item.status === "Done" ||
          (item.areaId && !active.has(item.areaId))
        )
          continue;
        if (!(await matchesAutomation(ctx, rule, item))) continue;
        if (rule.trigger === "due" && item.dueDate && item.dueDate <= date)
          await enqueue(
            ctx,
            rule,
            `due:${item._id}:${item.dueDate}`,
            now,
            item._id,
          );
        if (
          rule.trigger === "inactive" &&
          item.updatedAt <= now - rule.interval * day
        )
          await enqueue(
            ctx,
            rule,
            `inactive:${item._id}:${item.updatedAt}`,
            now,
            item._id,
          );
      }
      await ctx.db.patch("automationRules", rule._id, {
        nextRunAt: now + 3600000,
      });
    }
    return (
      await ctx.db
        .query("automationRuns")
        .withIndex("by_state_and_nextAttempt", (q) =>
          q.eq("state", "queued").lte("nextAttempt", now),
        )
        .take(25)
    ).map((row) => row._id);
  },
});

export const execute = internalMutation({
  args: { runId: v.id("automationRuns") },
  handler: async (ctx, args) => {
    const run = await ctx.db.get("automationRuns", args.runId);
    if (!run || run.state !== "queued") return;
    const rule = await ctx.db.get("automationRules", run.ruleId);
    const workspace = rule?.enabled && (await eligibleWorkspace(ctx, rule));
    if (!rule || !workspace) {
      await ctx.db.patch("automationRuns", run._id, {
        state: "cancelled",
        error: "Rule disabled or permission changed.",
      });
      return;
    }
    const item = run.itemId ? await ctx.db.get("items", run.itemId) : null;
    const areaId = rule.areaId ?? item?.areaId ?? null;
    const area = areaId ? await ctx.db.get("areas", areaId) : null;
    const now = Date.now();
    if (
      (run.itemId &&
        (!item || item.archived || item.workspaceId !== workspace._id)) ||
      !(await matchesAutomation(ctx, rule, item)) ||
      (areaId &&
        (!area || area.archived || area.workspaceId !== workspace._id)) ||
      (rule.trigger === "completed" && item?.status !== "Done") ||
      ((rule.trigger === "due" || rule.trigger === "inactive") &&
        item?.status === "Done")
    ) {
      await ctx.db.patch("automationRuns", run._id, {
        state: "cancelled",
        error: "The source no longer matches.",
      });
      return;
    }
    if (
      item &&
      ((rule.trigger === "due" &&
        (!item.dueDate ||
          item.dueDate > todayInTimezone(now, workspace.timezone ?? "UTC") ||
          run.eventKey !== `due:${item._id}:${item.dueDate}`)) ||
        (rule.trigger === "inactive" &&
          (item.updatedAt > now - rule.interval * day ||
            run.eventKey !== `inactive:${item._id}:${item.updatedAt}`)))
    ) {
      await ctx.db.patch("automationRuns", run._id, {
        state: "cancelled",
        error: "The deadline or activity changed.",
      });
      return;
    }
    if (run.goalId || run.habitId) {
      const goal = run.goalId ? await ctx.db.get("goals", run.goalId) : null;
      const habit = run.habitId
        ? await ctx.db.get("habits", run.habitId)
        : null;
      const rows =
        habit && run.sourceDate
          ? await ctx.db
              .query("goalActivities")
              .withIndex("by_workspaceId_and_date", (q) =>
                q.eq("workspaceId", workspace._id).eq("date", run.sourceDate!),
              )
              .take(3000)
          : await ctx.db
              .query("goalActivities")
              .withIndex("by_workspaceId_and_date", (q) =>
                q.eq("workspaceId", workspace._id),
              )
              .take(3000);
      const total = rows
        .filter(
          (row) =>
            !row.voided &&
            (goal
              ? row.goalIds.includes(goal._id)
              : habit &&
                row.habitId === habit._id &&
                row.profileId === run.progressProfileId),
        )
        .sort(
          (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt,
        )
        .reduce(
          (sum, row) => (row.mode === "absolute" ? row.value : sum + row.value),
          0,
        );
      const habitTarget =
        habit?.targetHistory?.findLast(
          (entry) => entry.date <= (run.sourceDate ?? ""),
        )?.target ??
        habit?.targetHistory?.[0]?.target ??
        habit?.target;
      if (
        (!goal && !habit) ||
        goal?.closed ||
        habit?.archived ||
        total < (goal?.target ?? habitTarget ?? 0)
      ) {
        await ctx.db.patch("automationRuns", run._id, {
          state: "cancelled",
          error: "The progress target is no longer met.",
        });
        return;
      }
    }
    if (rule.action === "priority") {
      if (!item) throw new Error("An Item is required.");
      await ctx.db.patch("items", item._id, { priority: 1, updatedAt: now });
    } else {
      const count = (
        await ctx.db
          .query("items")
          .withIndex("by_workspaceId", (q) =>
            q.eq("workspaceId", workspace._id),
          )
          .take(500)
      ).length;
      if (count >= 500) throw new Error("The Workspace is full.");
      const id = await ctx.db.insert("items", {
        workspaceId: workspace._id,
        areaId,
        parentId: null,
        title: cleanTitle(
          rule.title
            .replaceAll("{{title}}", item?.title ?? "Item")
            .slice(0, 240),
        ),
        type: rule.action === "reminder" ? "Note" : "Task",
        status: rule.action === "task" ? "Todo" : undefined,
        sharedCompletion:
          workspace.shared && rule.action === "task" ? "all" : undefined,
        dueDate: todayInTimezone(now, workspace.timezone ?? "UTC"),
        automationGenerated: true,
        archived: false,
        createdAt: now,
        updatedAt: now,
      });
      if (workspace.shared)
        await recordActivity(
          ctx,
          workspace._id,
          rule.action === "reminder"
            ? "Added a reminder"
            : "Created a Task from a rule",
          undefined,
          id,
        );
    }
    await ctx.db.patch("automationRuns", run._id, {
      state: "done",
      error: undefined,
      attempts: run.attempts + 1,
    });
  },
});

export const failed = internalMutation({
  args: { runId: v.id("automationRuns"), message: v.string() },
  handler: async (ctx, args) => {
    const run = await ctx.db.get("automationRuns", args.runId);
    if (!run || run.state !== "queued") return;
    const attempts = run.attempts + 1;
    await ctx.db.patch("automationRuns", run._id, {
      state: attempts >= 3 ? "failed" : "queued",
      attempts,
      nextAttempt: Date.now() + attempts * 60000,
      error: args.message.slice(0, 300),
    });
  },
});

export const tick = internalAction({
  args: {},
  handler: async (ctx) => {
    const ids: Id<"automationRuns">[] = await ctx.runMutation(
      internal.automations.collect,
      {},
    );
    await Promise.all(
      ids.map(async (runId) => {
        try {
          await ctx.runMutation(internal.automations.execute, { runId });
        } catch {
          await ctx.runMutation(internal.automations.failed, {
            runId,
            message:
              "The action could not finish. Check the rule and Workspace limits.",
          });
        }
      }),
    );
  },
});
