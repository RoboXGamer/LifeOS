import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export async function matchesAutomation(
  ctx: MutationCtx,
  rule: Doc<"automationRules">,
  item: Doc<"items"> | null,
) {
  if (!item)
    return !rule.typeFilter && !rule.statusFilter && !rule.tagFilters?.length;
  if (
    item.archived ||
    (rule.areaId && rule.areaId !== item.areaId) ||
    (rule.typeFilter && item.type !== rule.typeFilter) ||
    (rule.statusFilter && item.status !== rule.statusFilter)
  )
    return false;
  if (
    item.areaId &&
    (await ctx.db.get("areas", item.areaId))?.archived !== false
  )
    return false;
  if (!rule.tagFilters?.length) return true;
  const links = await ctx.db
    .query("itemTags")
    .withIndex("by_itemId", (q) => q.eq("itemId", item._id))
    .take(24);
  const tags = await Promise.all(
    links.map((link) => ctx.db.get("tags", link.tagId)),
  );
  return rule.tagFilters.every((filter) =>
    tags.some((tag) => tag?.normalizedName === filter),
  );
}

export async function queueAutomationEvent(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  trigger: "created" | "completed" | "goal" | "habit",
  eventKey: string,
  subject: {
    itemId?: Id<"items">;
    goalId?: Id<"goals">;
    habitId?: Id<"habits">;
    sourceDate?: string;
    progressProfileId?: Id<"profiles">;
  },
) {
  const rules = await ctx.db
    .query("automationRules")
    .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
    .take(30);
  const item = subject.itemId
    ? await ctx.db.get("items", subject.itemId)
    : null;
  const now = Date.now();
  for (const rule of rules) {
    if (
      !rule.enabled ||
      rule.trigger !== trigger ||
      !(await matchesAutomation(ctx, rule, item))
    )
      continue;
    const existing = await ctx.db
      .query("automationRuns")
      .withIndex("by_ruleId_and_eventKey", (q) =>
        q.eq("ruleId", rule._id).eq("eventKey", eventKey),
      )
      .unique();
    if (!existing)
      await ctx.db.insert("automationRuns", {
        workspaceId,
        ruleId: rule._id,
        eventKey,
        ...subject,
        at: now,
        nextAttempt: now,
        state: "queued",
        attempts: 0,
      });
  }
}
