import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { queueAutomationEvent } from "./automationEvents";

export function recordActivity(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  kind: string,
  actorId?: Id<"profiles">,
  itemId?: Id<"items">,
) {
  return ctx.db.insert("workspaceActivity", {
    workspaceId,
    kind,
    actorId,
    itemId,
    at: Date.now(),
  });
}

export function assignmentsFor(
  ctx: QueryCtx | MutationCtx,
  itemId: Id<"items">,
) {
  return ctx.db
    .query("taskAssignments")
    .withIndex("by_itemId", (q) => q.eq("itemId", itemId))
    .collect();
}

export async function refreshSharedCompletion(
  ctx: MutationCtx,
  item: Doc<"items">,
) {
  const assignments = (await assignmentsFor(ctx, item._id)).filter(
    (row) => row.state !== "waived",
  );
  const complete =
    assignments.length > 0 && assignments.every((row) => row.state === "done");
  const status = complete
    ? "Done"
    : assignments.some((row) => row.state === "done")
      ? "In Progress"
      : "Todo";
  if (item.status !== status) {
    const now = Date.now();
    await ctx.db.patch("items", item._id, {
      status,
      updatedAt: now,
      completedAt: complete ? now : undefined,
    });
    if (complete || item.status === "Done")
      await recordCompletion(ctx, item, complete, now);
  }
}

export async function recordCompletion(
  ctx: MutationCtx,
  item: Pick<Doc<"items">, "_id" | "workspaceId">,
  done: boolean,
  at: number,
) {
  const id = await ctx.db.insert("completionEvents", {
    workspaceId: item.workspaceId,
    itemId: item._id,
    at,
    done,
  });
  if (done)
    await queueAutomationEvent(
      ctx,
      item.workspaceId,
      "completed",
      `completed:${id}`,
      { itemId: item._id },
    );
}

export function todayInTimezone(now: number, timezone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (key: string) =>
    parts.find((value) => value.type === key)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function checkedTimezone(value: string) {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions()
      .timeZone;
  } catch {
    throw new Error("Choose a valid time zone.");
  }
}
