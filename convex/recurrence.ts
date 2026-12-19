import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import {
  requireItemAccess,
  requireWorkspaceAccess,
  requireWorkspaceManager,
  workspaceRole,
} from "./lib/auth";
import {
  assignmentsFor,
  checkedTimezone,
  recordActivity,
  todayInTimezone,
} from "./lib/collaboration";
import { latestDue, nextRecurrence } from "./lib/recurrence";
import { cleanDueDate } from "./lib/validation";
import { itemWithTags, setItemTags } from "./items";
import { queueAutomationEvent } from "./lib/automationEvents";

const config = {
  frequency: v.union(
    v.literal("days"),
    v.literal("weekdays"),
    v.literal("weeks"),
    v.literal("months"),
  ),
  interval: v.number(),
  weekdays: v.array(v.number()),
  mode: v.union(v.literal("calendar"), v.literal("completion")),
  timezone: v.string(),
  anchor: v.string(),
  endDate: v.optional(v.string()),
};

export const list = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    await requireWorkspaceAccess(ctx, args.workspaceId);
    const schedules = await ctx.db
      .query("recurrenceSchedules")
      .withIndex("by_workspaceId_and_itemId", (q) =>
        q.eq("workspaceId", args.workspaceId),
      )
      .take(100);
    return Promise.all(
      schedules.map(async (schedule) => ({
        ...schedule,
        title:
          (await ctx.db.get("items", schedule.itemId))?.title ??
          "Unavailable Item",
        occurrences: await ctx.db
          .query("recurrenceOccurrences")
          .withIndex("by_scheduleId_and_date", (q) =>
            q.eq("scheduleId", schedule._id),
          )
          .order("desc")
          .take(12),
      })),
    );
  },
});

const isDone = (item: Doc<"items">) =>
  item.status === "Done" ||
  item.financialState === "Spent" ||
  item.financialState === "Received";

export const save = mutation({
  args: { itemId: v.id("items"), ...config },
  handler: async (ctx, args) => {
    const { workspace, item, role } = await requireItemAccess(ctx, args.itemId);
    requireWorkspaceManager(role);
    if (
      workspace.archived ||
      item.archived ||
      !["Task", "Event", "Expense", "Income"].includes(item.type ?? "") ||
      (args.mode === "completion" && item.type === "Event")
    )
      throw new Error(
        "Choose an active Item with a compatible recurrence mode.",
      );
    const anchor = cleanDueDate(args.anchor);
    const endDate = cleanDueDate(args.endDate);
    const weekdays = [...new Set(args.weekdays)];
    if (
      !anchor ||
      (endDate && endDate < anchor) ||
      !Number.isInteger(args.interval) ||
      args.interval < 1 ||
      args.interval > 365 ||
      (args.frequency === "weekdays" &&
        (!weekdays.length ||
          weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)))
    ) {
      throw new Error("Choose valid recurrence dates, weekdays, and interval.");
    }
    const timezone = checkedTimezone(args.timezone);
    const fields = {
      frequency: args.frequency,
      interval: args.interval,
      weekdays,
      mode: args.mode,
      timezone,
      anchor,
      endDate,
    };
    const current = await ctx.db
      .query("recurrenceSchedules")
      .withIndex("by_workspaceId_and_itemId", (q) =>
        q.eq("workspaceId", workspace._id).eq("itemId", item._id),
      )
      .unique();
    const now = Date.now();
    const next =
      args.frequency === "weekdays" &&
      !weekdays.includes(new Date(anchor + "T12:00:00.000Z").getUTCDay())
        ? nextRecurrence(fields, anchor)
        : anchor;
    const nextDate =
      current?.currentItemId && args.mode === "completion"
        ? undefined
        : current?.currentItemId
          ? nextRecurrence(
              fields,
              (await ctx.db.get("items", current.currentItemId))?.dueDate ??
                anchor,
            )
          : next;
    if (current) {
      await ctx.db.patch("recurrenceSchedules", current._id, {
        ...fields,
        nextDate,
        state: "active",
        scanAt: now,
        error: undefined,
      });
    } else {
      const schedules = await ctx.db
        .query("recurrenceSchedules")
        .withIndex("by_workspaceId_and_itemId", (q) =>
          q.eq("workspaceId", workspace._id),
        )
        .take(100);
      if (schedules.length >= 100) throw new Error("Schedule limit reached.");
      const first = !isDone(item) && item.dueDate === next;
      const id = await ctx.db.insert("recurrenceSchedules", {
        ...fields,
        workspaceId: workspace._id,
        itemId: item._id,
        state: "active",
        scanAt: now,
        currentItemId: first ? item._id : undefined,
        nextDate: first
          ? args.mode === "completion"
            ? undefined
            : nextRecurrence(fields, next)
          : next,
      });
      if (first)
        await ctx.db.insert("recurrenceOccurrences", {
          workspaceId: workspace._id,
          scheduleId: id,
          itemId: item._id,
          date: next,
          state: "pending",
        });
    }
  },
});

export const control = mutation({
  args: {
    scheduleId: v.id("recurrenceSchedules"),
    action: v.union(
      v.literal("pause"),
      v.literal("resume"),
      v.literal("end"),
      v.literal("skip"),
      v.literal("snooze"),
    ),
    date: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db.get("recurrenceSchedules", args.scheduleId);
    if (!row) throw new Error("Schedule not found.");
    const { workspace, role } = await requireWorkspaceAccess(
      ctx,
      row.workspaceId,
    );
    requireWorkspaceManager(role);
    if (workspace.archived) throw new Error("Restore the Workspace first.");
    if (args.action === "pause" || args.action === "end") {
      await ctx.db.patch("recurrenceSchedules", row._id, {
        state: args.action === "end" ? "ended" : "paused",
        scanAt: undefined,
      });
      return;
    }
    if (row.state === "ended")
      throw new Error("Edit this schedule to restart it.");
    const now = Date.now();
    if (args.action === "resume") {
      await ctx.db.patch("recurrenceSchedules", row._id, {
        state: "active",
        scanAt: now,
        error: undefined,
      });
      return;
    }
    const day = todayInTimezone(now, row.timezone);
    if (args.action === "snooze") {
      const date = cleanDueDate(args.date);
      if (!date || date <= day || (row.endDate && date > row.endDate))
        throw new Error("Choose a later date within this schedule.");
      if (row.currentItemId)
        await ctx.db.patch("items", row.currentItemId, {
          dueDate: date,
          startsAt: undefined,
          endsAt: undefined,
          updatedAt: now,
        });
      else
        await ctx.db.patch("recurrenceSchedules", row._id, {
          nextDate: date,
          scanAt: row.state === "active" ? now : undefined,
        });
      return;
    }
    if (!row.currentItemId) throw new Error("There is no open occurrence.");
    const currentId = row.currentItemId;
    const current = await ctx.db.get("items", currentId);
    if (!current || isDone(current))
      throw new Error("Choose an unfinished occurrence.");
    const entries = await ctx.db
      .query("recurrenceOccurrences")
      .withIndex("by_itemId", (q) => q.eq("itemId", currentId))
      .collect();
    const entry = entries.find(
      (record) => record.scheduleId === row._id && record.state === "pending",
    );
    if (!entry) throw new Error("Occurrence not found.");
    await ctx.db.patch("recurrenceOccurrences", entry._id, {
      state: "skipped",
      completedAt: now,
    });
    await ctx.db.patch("items", currentId, { archived: true, updatedAt: now });
    await ctx.db.patch("recurrenceSchedules", row._id, {
      currentItemId: undefined,
      nextDate:
        row.mode === "completion"
          ? nextRecurrence(row, day)
          : (row.nextDate ?? nextRecurrence(row, entry.date)),
      scanAt: row.state === "active" ? now : undefined,
    });
  },
});

async function processSchedule(
  ctx: MutationCtx,
  row: Doc<"recurrenceSchedules">,
  now: number,
) {
  const today = todayInTimezone(now, row.timezone);
  const [workspace, source] = await Promise.all([
    ctx.db.get("workspaces", row.workspaceId),
    ctx.db.get("items", row.itemId),
  ]);
  const area = source?.areaId ? await ctx.db.get("areas", source.areaId) : null;
  const current = row.currentItemId
    ? await ctx.db.get("items", row.currentItemId)
    : null;
  const sourceWasSkipped =
    source?.archived &&
    (
      await ctx.db
        .query("recurrenceOccurrences")
        .withIndex("by_itemId", (q) => q.eq("itemId", source._id))
        .collect()
    ).some(
      (entry) => entry.scheduleId === row._id && entry.state === "skipped",
    );
  if (
    !workspace ||
    workspace.archived ||
    !source ||
    (source.archived && !sourceWasSkipped) ||
    !["Task", "Event", "Expense", "Income"].includes(source.type ?? "") ||
    (row.mode === "completion" && source.type === "Event") ||
    (source.areaId && (!area || area.archived)) ||
    (row.currentItemId && (!current || current.archived))
  ) {
    await ctx.db.patch("recurrenceSchedules", row._id, {
      state: "paused",
      scanAt: undefined,
      error: "Restore the source or occurrence before resuming.",
    });
    return;
  }
  let next = row.nextDate;
  if (current) {
    const complete =
      source.type === "Event"
        ? (current.dueDate ?? "") < today
        : isDone(current);
    if (!complete) {
      await ctx.db.patch("recurrenceSchedules", row._id, {
        scanAt: now + 60000,
      });
      return;
    }
    const entries = await ctx.db
      .query("recurrenceOccurrences")
      .withIndex("by_itemId", (q) => q.eq("itemId", current._id))
      .collect();
    const entry = entries.find(
      (record) => record.scheduleId === row._id && record.state === "pending",
    );
    if (entry)
      await ctx.db.patch("recurrenceOccurrences", entry._id, {
        state: "done",
        completedAt: current.completedAt ?? now,
      });
    if (row.mode === "completion")
      next = nextRecurrence(
        row,
        todayInTimezone(current.completedAt ?? now, row.timezone),
      );
    await ctx.db.patch("recurrenceSchedules", row._id, {
      currentItemId: undefined,
      nextDate: next,
    });
  }
  if (!next || (row.endDate && next > row.endDate)) {
    await ctx.db.patch("recurrenceSchedules", row._id, {
      state: "ended",
      scanAt: undefined,
      nextDate: undefined,
    });
    return;
  }
  if (next > today) {
    await ctx.db.patch("recurrenceSchedules", row._id, { scanAt: now + 60000 });
    return;
  }
  const date =
    row.mode === "calendar"
      ? latestDue(
          row,
          next,
          row.endDate && row.endDate < today ? row.endDate : today,
        )
      : next;
  const exists = await ctx.db
    .query("recurrenceOccurrences")
    .withIndex("by_scheduleId_and_date", (q) =>
      q.eq("scheduleId", row._id).eq("date", date),
    )
    .unique();
  if (exists) {
    await ctx.db.patch("recurrenceSchedules", row._id, {
      nextDate: nextRecurrence(row, date),
      scanAt: now + 60000,
    });
    return;
  }
  const count = (
    await ctx.db
      .query("items")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", row.workspaceId))
      .take(500)
  ).length;
  if (count >= 500) {
    await ctx.db.patch("recurrenceSchedules", row._id, {
      state: "paused",
      scanAt: undefined,
      error: "The Workspace is full.",
    });
    return;
  }
  const parent = source.parentId
    ? await ctx.db.get("items", source.parentId)
    : null;
  const itemId = await ctx.db.insert("items", {
    workspaceId: row.workspaceId,
    areaId: source.areaId,
    type: source.type,
    status: source.type === "Task" ? "Todo" : undefined,
    parentId: parent && !parent.archived ? parent._id : null,
    title: source.title,
    description: source.description,
    priority: source.priority,
    dueDate: date,
    amount: source.amount,
    financialState:
      source.type === "Income"
        ? "Expected"
        : source.type === "Expense"
          ? "Planned"
          : undefined,
    sharedCompletion: source.sharedCompletion,
    goalId: source.goalId,
    archived: false,
    createdAt: now,
    updatedAt: now,
  });
  await setItemTags(
    ctx,
    itemId,
    row.workspaceId,
    (await itemWithTags(ctx, source)).tags,
  );
  if (workspace.shared && source.type === "Task") {
    const assigned = await assignmentsFor(ctx, source._id);
    for (const profileId of new Set(
      assigned
        .filter((row) => row.state === "pending" || row.state === "done")
        .map((row) => row.profileId),
    )) {
      const profile = await ctx.db.get("profiles", profileId);
      if (profile && (await workspaceRole(ctx, workspace, profile)))
        await ctx.db.insert("taskAssignments", {
          workspaceId: workspace._id,
          itemId,
          profileId,
          state: "pending",
        });
    }
  }
  await ctx.db.insert("recurrenceOccurrences", {
    workspaceId: workspace._id,
    scheduleId: row._id,
    itemId,
    date,
    state: "pending",
  });
  await ctx.db.patch("recurrenceSchedules", row._id, {
    currentItemId: itemId,
    nextDate: row.mode === "completion" ? undefined : nextRecurrence(row, date),
    scanAt: now + 60000,
    error: undefined,
  });
  await queueAutomationEvent(
    ctx,
    row.workspaceId,
    "created",
    `created:${itemId}`,
    { itemId },
  );
  if (workspace.shared)
    await recordActivity(
      ctx,
      workspace._id,
      "Created a recurring occurrence",
      undefined,
      itemId,
    );
}

export const tick = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db
      .query("recurrenceSchedules")
      .withIndex("by_state_and_scanAt", (q) =>
        q.eq("state", "active").gt("scanAt", undefined).lte("scanAt", now),
      )
      .take(10);
    for (const row of rows) await processSchedule(ctx, row, now);
  },
});
