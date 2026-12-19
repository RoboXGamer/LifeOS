import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireWorkspaceAccess, requireWorkspaceManager } from "./lib/auth";
import { recordActivity, todayInTimezone } from "./lib/collaboration";
import { cleanDueDate, cleanName } from "./lib/validation";
import { queueAutomationEvent } from "./lib/automationEvents";

const scope = { workspaceId: v.id("workspaces") };
type DbCtx = MutationCtx | QueryCtx;
const activeEntries = (ctx: DbCtx, id: Id<"workspaces">) =>
  ctx.db
    .query("goalActivities")
    .withIndex("by_workspaceId_and_date", (q) => q.eq("workspaceId", id))
    .take(3000);
const sum = (rows: Doc<"goalActivities">[]) =>
  Math.round(
    rows
      .filter((row) => !row.voided)
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
      .reduce(
        (total, row) =>
          row.mode === "absolute" ? row.value : total + row.value,
        0,
      ) * 1e6,
  ) / 1e6;

function positive(value: number, label: string) {
  if (!Number.isFinite(value) || value <= 0 || value > 1e9)
    throw new Error(`Enter a valid ${label}.`);
  return value;
}

export const view = query({
  args: { ...scope, weekFrom: v.string(), weekTo: v.string() },
  handler: async (ctx, args) => {
    const { profile } = await requireWorkspaceAccess(ctx, args.workspaceId);
    const [goals, habits, entries] = await Promise.all([
      ctx.db
        .query("goals")
        .withIndex("by_workspaceId", (q) =>
          q.eq("workspaceId", args.workspaceId),
        )
        .take(100),
      ctx.db
        .query("habits")
        .withIndex("by_workspaceId", (q) =>
          q.eq("workspaceId", args.workspaceId),
        )
        .take(100),
      activeEntries(ctx, args.workspaceId),
    ]);
    const dated = entries.filter(
      (row) =>
        !row.voided && row.date >= args.weekFrom && row.date <= args.weekTo,
    );
    return {
      me: profile._id,
      goals: goals.map((goal) => ({
        ...goal,
        current: sum(entries.filter((row) => row.goalIds.includes(goal._id))),
        personal: sum(
          entries.filter(
            (row) =>
              row.goalIds.includes(goal._id) && row.profileId === profile._id,
          ),
        ),
      })),
      habits: await Promise.all(
        habits
          .filter((habit) => !habit.archived)
          .map(async (habit) => {
            const mine = dated.filter(
              (row) =>
                row.habitId === habit._id && row.profileId === profile._id,
            );
            const days = [...new Set(mine.map((row) => row.date))];
            const marks = await ctx.db
              .query("habitDayMarks")
              .withIndex("by_habitId_and_profileId_and_date", (q) =>
                q
                  .eq("habitId", habit._id)
                  .eq("profileId", profile._id)
                  .gte("date", args.weekFrom)
                  .lte("date", args.weekTo),
              )
              .take(7);
            return {
              ...habit,
              daysMet: days.filter((day) => {
                const target =
                  habit.targetHistory?.findLast((entry) => entry.date <= day)
                    ?.target ??
                  habit.targetHistory?.[0]?.target ??
                  habit.target;
                return sum(mine.filter((row) => row.date === day)) >= target;
              }).length,
              marks,
            };
          }),
      ),
      recent: entries.slice(-40).reverse(),
    };
  },
});

export const markHabitDay = mutation({
  args: {
    ...scope,
    habitId: v.id("habits"),
    date: v.string(),
    state: v.optional(v.union(v.literal("rest"), v.literal("skip"))),
  },
  handler: async (ctx, args) => {
    const { profile, workspace } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    const habit = await ctx.db.get("habits", args.habitId);
    const date = cleanDueDate(args.date);
    if (
      !date ||
      workspace.archived ||
      !habit ||
      habit.workspaceId !== workspace._id ||
      habit.archived
    )
      throw new Error("Choose an active Habit and a date.");
    const current = await ctx.db
      .query("habitDayMarks")
      .withIndex("by_habitId_and_profileId_and_date", (q) =>
        q
          .eq("habitId", habit._id)
          .eq("profileId", profile._id)
          .eq("date", date),
      )
      .unique();
    if (args.state) {
      if (current)
        await ctx.db.patch("habitDayMarks", current._id, { state: args.state });
      else
        await ctx.db.insert("habitDayMarks", {
          workspaceId: workspace._id,
          habitId: habit._id,
          profileId: profile._id,
          date,
          state: args.state,
        });
    } else if (current) await ctx.db.delete("habitDayMarks", current._id);
  },
});

export const goal = mutation({
  args: {
    ...scope,
    id: v.optional(v.id("goals")),
    title: v.string(),
    unit: v.string(),
    target: v.number(),
    dueDate: v.optional(v.string()),
    parentId: v.optional(v.id("goals")),
    closed: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { workspace, role, profile } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    if (workspace.archived) throw new Error("Restore the Workspace first.");
    if (args.id) requireWorkspaceManager(role);
    const old = args.id ? await ctx.db.get("goals", args.id) : null;
    if (args.id && old?.workspaceId !== workspace._id)
      throw new Error("Goal not found.");
    const parent = args.parentId
      ? await ctx.db.get("goals", args.parentId)
      : null;
    if (
      args.parentId &&
      (!parent ||
        parent.workspaceId !== workspace._id ||
        parent.parentId ||
        parent._id === old?._id)
    )
      throw new Error("Choose a top-level Goal.");
    if (old && args.parentId) {
      const goals = await ctx.db
        .query("goals")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))
        .take(100);
      if (goals.some((goal) => goal.parentId === old._id))
        throw new Error("This Goal already has milestones.");
    }
    const unit = cleanName(args.unit, "Unit", 30).toLowerCase();
    if (old && old.unit !== unit)
      throw new Error("Create a new Goal to change its unit.");
    const target = positive(args.target, "target");
    const targetHistory =
      old?.targetHistory ??
      (old ? [{ target: old.target, at: old.createdAt }] : []);
    if (!old || old.target !== target) {
      if (targetHistory.length >= 100)
        throw new Error("Goal target history limit reached.");
      targetHistory.push({ target, at: Date.now() });
    }
    const fields = {
      title: cleanName(args.title, "Goal"),
      unit,
      target,
      targetHistory,
      dueDate: cleanDueDate(args.dueDate),
      parentId: args.parentId,
      closed: args.closed ?? false,
    };
    if (old) await ctx.db.patch("goals", old._id, fields);
    else {
      const rows = await ctx.db
        .query("goals")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))
        .take(100);
      if (rows.length >= 100) throw new Error("Goal limit reached.");
      await ctx.db.insert("goals", {
        ...fields,
        workspaceId: workspace._id,
        ownerId: profile._id,
        createdAt: Date.now(),
      });
    }
    if (workspace.shared)
      await recordActivity(
        ctx,
        workspace._id,
        old ? "Updated a goal" : "Created a goal",
        profile._id,
      );
  },
});

export const habit = mutation({
  args: {
    ...scope,
    id: v.optional(v.id("habits")),
    title: v.string(),
    unit: v.string(),
    target: v.number(),
    daysPerWeek: v.number(),
    goalIds: v.array(v.id("goals")),
    archived: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { workspace, profile, role } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    if (workspace.archived) throw new Error("Restore the Workspace first.");
    const old = args.id ? await ctx.db.get("habits", args.id) : null;
    if (args.id && old?.workspaceId !== workspace._id)
      throw new Error("Habit not found.");
    if (old && old.ownerId !== profile._id) requireWorkspaceManager(role);
    if (
      !Number.isInteger(args.daysPerWeek) ||
      args.daysPerWeek < 1 ||
      args.daysPerWeek > 7
    )
      throw new Error("Choose 1 to 7 days per week.");
    const goalIds = [...new Set(args.goalIds)];
    if (goalIds.length > 10) throw new Error("Link up to 10 Goals.");
    const unit = cleanName(args.unit, "Unit", 30).toLowerCase();
    if (old && old.unit !== unit)
      throw new Error("Create a new Habit to change its unit.");
    for (const id of goalIds) {
      const goal = await ctx.db.get("goals", id);
      if (
        !goal ||
        goal.workspaceId !== workspace._id ||
        goal.unit !== unit ||
        goal.closed
      )
        throw new Error("Link active Goals with the same unit.");
    }
    const target = positive(args.target, "target");
    const targetHistory =
      old?.targetHistory ??
      (old
        ? [
            {
              target: old.target,
              daysPerWeek: old.daysPerWeek,
              date: "0001-01-01",
            },
          ]
        : []);
    if (!old || old.target !== target || old.daysPerWeek !== args.daysPerWeek) {
      if (targetHistory.length >= 100)
        throw new Error("Habit target history limit reached.");
      targetHistory.push({
        target,
        daysPerWeek: args.daysPerWeek,
        date: todayInTimezone(Date.now(), workspace.timezone ?? "UTC"),
      });
    }
    const fields = {
      title: cleanName(args.title, "Habit"),
      unit,
      target,
      targetHistory,
      daysPerWeek: args.daysPerWeek,
      goalIds,
      archived: args.archived ?? false,
    };
    if (old) await ctx.db.patch("habits", old._id, fields);
    else {
      const rows = await ctx.db
        .query("habits")
        .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspace._id))
        .take(100);
      if (rows.length >= 100) throw new Error("Habit limit reached.");
      await ctx.db.insert("habits", {
        ...fields,
        workspaceId: workspace._id,
        ownerId: profile._id,
      });
    }
  },
});

export const log = mutation({
  args: {
    ...scope,
    key: v.string(),
    habitId: v.optional(v.id("habits")),
    goalId: v.optional(v.id("goals")),
    itemId: v.optional(v.id("items")),
    date: v.string(),
    value: v.number(),
    mode: v.optional(v.union(v.literal("increment"), v.literal("absolute"))),
  },
  handler: async (ctx, args) => {
    const { workspace, profile } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    if (workspace.archived) throw new Error("Restore the Workspace first.");
    const date = cleanDueDate(args.date);
    if (!date || (args.habitId === undefined && args.goalId === undefined))
      throw new Error("Choose a date and a Habit or Goal.");
    const activityKey = `${profile._id}:${cleanName(args.key, "Activity key")}`;
    const prior = await ctx.db
      .query("goalActivities")
      .withIndex("by_workspaceId_and_activityKey", (q) =>
        q.eq("workspaceId", workspace._id).eq("activityKey", activityKey),
      )
      .unique();
    if (prior) return prior._id;
    const habit = args.habitId
      ? await ctx.db.get("habits", args.habitId)
      : null;
    const goal = args.goalId ? await ctx.db.get("goals", args.goalId) : null;
    if (args.mode === "absolute" && (workspace.shared || habit || !goal))
      throw new Error(
        "Absolute readings are available for private Goals only.",
      );
    if (
      args.habitId &&
      (!habit || habit.workspaceId !== workspace._id || habit.archived)
    )
      throw new Error("Choose an active Habit.");
    if (
      args.goalId &&
      (!goal ||
        goal.workspaceId !== workspace._id ||
        goal.closed ||
        (habit && habit.unit !== goal.unit))
    )
      throw new Error("Choose a compatible active Goal.");
    if (args.itemId) {
      const item = await ctx.db.get("items", args.itemId);
      if (!item || item.workspaceId !== workspace._id || item.archived)
        throw new Error("Choose an active Workspace Item.");
    }
    const unit = habit?.unit ?? goal?.unit;
    if (!unit) throw new Error("Choose a unit.");
    const goalIds: Id<"goals">[] = [];
    for (const id of new Set([
      ...(habit?.goalIds ?? []),
      ...(goal ? [goal._id] : []),
    ])) {
      const linked = await ctx.db.get("goals", id);
      if (
        linked &&
        !linked.closed &&
        linked.unit === unit &&
        linked.workspaceId === workspace._id
      )
        goalIds.push(id);
    }
    const before = await activeEntries(ctx, workspace._id);
    if (before.length >= 3000) throw new Error("Activity limit reached.");
    const value =
      args.mode === "absolute" && args.value === 0
        ? 0
        : positive(args.value, "amount");
    const id = await ctx.db.insert("goalActivities", {
      workspaceId: workspace._id,
      profileId: profile._id,
      activityKey,
      habitId: habit?._id,
      goalIds,
      itemId: args.itemId,
      date,
      unit,
      value,
      mode: args.mode,
      voided: false,
      createdAt: Date.now(),
    });
    const recorded = (await ctx.db.get("goalActivities", id))!;
    for (const goalId of goalIds) {
      const entry = await ctx.db.get("goals", goalId);
      const goalEntries = before.filter((row) => row.goalIds.includes(goalId));
      if (
        entry &&
        sum(goalEntries) < entry.target &&
        sum([...goalEntries, recorded]) >= entry.target
      )
        await queueAutomationEvent(
          ctx,
          workspace._id,
          "goal",
          `goal:${goalId}:${id}`,
          { goalId, sourceDate: date },
        );
    }
    if (habit) {
      const current = sum(
        before.filter(
          (row) =>
            row.habitId === habit._id &&
            row.profileId === profile._id &&
            row.date === date,
        ),
      );
      const target =
        habit.targetHistory?.findLast((entry) => entry.date <= date)?.target ??
        habit.targetHistory?.[0]?.target ??
        habit.target;
      if (current < target && current + value >= target)
        await queueAutomationEvent(
          ctx,
          workspace._id,
          "habit",
          `habit:${habit._id}:${profile._id}:${date}`,
          {
            habitId: habit._id,
            sourceDate: date,
            progressProfileId: profile._id,
          },
        );
    }
    return id;
  },
});

export const correct = mutation({
  args: {
    ...scope,
    activityId: v.id("goalActivities"),
    value: v.optional(v.number()),
    voided: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { workspace, profile, role } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    const record = await ctx.db.get("goalActivities", args.activityId);
    if (workspace.archived || !record || record.workspaceId !== workspace._id)
      throw new Error("Activity not found.");
    if (record.profileId !== profile._id) requireWorkspaceManager(role);
    const value =
      args.value === undefined
        ? record.value
        : record.mode === "absolute" && args.value === 0
          ? 0
          : positive(args.value, "amount");
    if (record.value === value && record.voided === args.voided) return;
    await ctx.db.patch("goalActivities", record._id, {
      value,
      voided: args.voided,
    });
    await ctx.db.insert("activityRevisions", {
      workspaceId: workspace._id,
      activityId: record._id,
      previous: record.value,
      current: value,
      voided: args.voided,
      actorId: profile._id,
      at: Date.now(),
    });
  },
});

export const revisions = query({
  args: { ...scope, activityId: v.id("goalActivities") },
  handler: async (ctx, args) => {
    await requireWorkspaceAccess(ctx, args.workspaceId);
    if (
      (await ctx.db.get("goalActivities", args.activityId))?.workspaceId !==
      args.workspaceId
    )
      return [];
    return await ctx.db
      .query("activityRevisions")
      .withIndex("by_activityId", (q) => q.eq("activityId", args.activityId))
      .order("desc")
      .take(50);
  },
});

export const linkTask = mutation({
  args: { ...scope, itemId: v.id("items"), goalId: v.optional(v.id("goals")) },
  handler: async (ctx, args) => {
    const { workspace, profile } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    const item = await ctx.db.get("items", args.itemId);
    const goal = args.goalId ? await ctx.db.get("goals", args.goalId) : null;
    if (
      workspace.archived ||
      !item ||
      item.workspaceId !== workspace._id ||
      item.archived ||
      item.type !== "Task" ||
      (args.goalId &&
        (!goal || goal.workspaceId !== workspace._id || goal.closed))
    )
      throw new Error("Choose an active Task and Goal.");
    await ctx.db.patch("items", item._id, {
      goalId: goal?._id,
      updatedAt: Date.now(),
    });
    if (workspace.shared)
      await recordActivity(
        ctx,
        workspace._id,
        "Updated a goal’s tasks",
        profile._id,
        item._id,
      );
  },
});
