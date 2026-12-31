import { v } from "convex/values";
import { relationKind } from "./lib/validators";
import { defaults, laneOf } from "./lib/board";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import {
  requireAreaAccess,
  requireAreaOwner,
  requireItemAccess,
  requireItemOwner,
  requireProfile,
  requireWorkspaceOwner,
  requireWorkspaceAccess,
  findWorkspaceAccess,
  requireWorkspaceManager,
  workspaceRole,
} from "./lib/auth";
import {
  assignmentsFor,
  recordActivity,
  recordCompletion,
  refreshSharedCompletion,
} from "./lib/collaboration";
import { queueAutomationEvent } from "./lib/automationEvents";
import {
  cleanAmount,
  cleanDescription,
  cleanDueDate,
  cleanTagName,
  cleanTitle,
} from "./lib/validation";
import {
  financialState,
  itemStatus,
  itemType,
  itemView,
} from "./lib/validators";

const nullableFinancialState = v.union(financialState, v.null());
const nullableItemType = v.union(itemType, v.null());
const nullableItemStatus = v.union(itemStatus, v.null());
const nullablePriority = v.union(
  v.literal(1),
  v.literal(2),
  v.literal(3),
  v.null(),
);

const itemInput = {
  title: v.string(),
  areaId: v.union(v.id("areas"), v.null()),
  type: nullableItemType,
  status: nullableItemStatus,
  priority: nullablePriority,
  dueDate: v.union(v.string(), v.null()),
  amount: v.union(v.number(), v.null()),
  financialState: nullableFinancialState,
  description: v.union(v.string(), v.null()),
  parentId: v.union(v.id("items"), v.null()),
  tags: v.array(v.string()),
};

type ItemType = "Task" | "Note" | "Event" | "Expense" | "Income";
type FinancialState = "Planned" | "Spent" | "Expected" | "Received";
type ItemStatus = "Todo" | "In Progress" | "Done";
type ItemInput = {
  title: string;
  areaId: Id<"areas"> | null;
  type: ItemType | null;
  status: ItemStatus | null;
  priority: 1 | 2 | 3 | null;
  dueDate: string | null;
  amount: number | null;
  financialState: FinancialState | null;
  description: string | null;
  parentId: Id<"items"> | null;
  tags: string[];
};

type DatabaseCtx = QueryCtx | MutationCtx;

export async function itemWithTags(ctx: DatabaseCtx, item: Doc<"items">) {
  const links = await ctx.db
    .query("itemTags")
    .withIndex("by_itemId", (q) => q.eq("itemId", item._id))
    .take(24);
  const tags = (
    await Promise.all(links.map((link) => ctx.db.get("tags", link.tagId)))
  )
    .filter((tag): tag is Doc<"tags"> => tag !== null)
    .map((tag) => tag.name);
  return { ...item, tags };
}

async function visibleAreaIds(ctx: QueryCtx, workspaceId: Id<"workspaces">) {
  const areas = await ctx.db
    .query("areas")
    .withIndex("by_workspaceId_and_archived", (q) =>
      q.eq("workspaceId", workspaceId).eq("archived", false),
    )
    .take(100);
  return new Set(areas.map((area) => area._id));
}

async function validateLocation(
  ctx: DatabaseCtx,
  workspaceId: Id<"workspaces">,
  areaId: Id<"areas"> | null,
  type: ItemType | null,
) {
  if (!areaId) return;
  if (!type) throw new Error("Choose an Item type before assigning an Area.");
  const { area } = await requireAreaAccess(ctx, areaId);
  if (area.workspaceId !== workspaceId || area.archived) {
    throw new Error("Area not found.");
  }
}

function normalizedFields(input: ItemInput) {
  const type = input.type ?? undefined;
  const description = cleanDescription(input.description ?? undefined);
  const shared = {
    title: cleanTitle(input.title),
    type,
    priority: input.priority ?? undefined,
    dueDate: cleanDueDate(input.dueDate),
    description,
  };
  if (type === "Task") {
    return {
      ...shared,
      status: input.status ?? "Todo",
      amount: undefined,
      financialState: undefined,
    };
  }
  if (type === "Expense" || type === "Income") {
    const defaultState = type === "Expense" ? "Planned" : "Expected";
    const financialState = input.financialState ?? defaultState;
    if (
      (type === "Expense" &&
        financialState !== "Planned" &&
        financialState !== "Spent") ||
      (type === "Income" &&
        financialState !== "Expected" &&
        financialState !== "Received")
    ) {
      throw new Error(`Choose a valid ${type} status.`);
    }
    return {
      ...shared,
      status: undefined,
      amount: cleanAmount(input.amount),
      financialState,
    };
  }
  return {
    ...shared,
    status: undefined,
    amount: undefined,
    financialState: undefined,
  };
}

export async function setItemTags(
  ctx: MutationCtx,
  itemId: Id<"items">,
  workspaceId: Id<"workspaces">,
  values: string[],
) {
  if (values.length > 12) throw new Error("Use no more than 12 tags per Item.");
  const normalized = [
    ...new Map(
      values.map((value) => {
        const tag = cleanTagName(value);
        return [tag.normalizedName, tag] as const;
      }),
    ).values(),
  ];
  const existingLinks = await ctx.db
    .query("itemTags")
    .withIndex("by_itemId", (q) => q.eq("itemId", itemId))
    .take(100);
  for (const link of existingLinks) await ctx.db.delete("itemTags", link._id);

  let tagCount: number | undefined;
  for (const value of normalized) {
    let tag = await ctx.db
      .query("tags")
      .withIndex("by_workspaceId_and_normalizedName", (q) =>
        q
          .eq("workspaceId", workspaceId)
          .eq("normalizedName", value.normalizedName),
      )
      .unique();
    if (!tag) {
      if (tagCount === undefined) {
        tagCount = (
          await ctx.db
            .query("tags")
            .withIndex("by_workspaceId", (q) =>
              q.eq("workspaceId", workspaceId),
            )
            .take(201)
        ).length;
      }
      if (tagCount >= 200) {
        throw new Error("A Workspace can have at most 200 Tags.");
      }
      const tagId = await ctx.db.insert("tags", {
        workspaceId,
        name: value.name,
        normalizedName: value.normalizedName,
        createdAt: Date.now(),
      });
      tagCount += 1;
      tag = (await ctx.db.get("tags", tagId))!;
    }
    await ctx.db.insert("itemTags", {
      workspaceId,
      itemId,
      tagId: tag._id,
      createdAt: Date.now(),
    });
  }
}

async function family(ctx: DatabaseCtx, item: Doc<"items">) {
  const rootId = item.parentId ?? item._id;
  const root = item.parentId ? await ctx.db.get("items", rootId) : item;
  if (!root) throw new Error("Parent Item not found.");
  const children = await ctx.db
    .query("items")
    .withIndex("by_parentId", (q) => q.eq("parentId", rootId))
    .collect();
  return { root, children };
}

export async function requireItemCapacity(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  count = 1,
) {
  const existing = await ctx.db
    .query("items")
    .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
    .take(501);
  if (existing.length + count > 500) {
    throw new Error("A Workspace can have at most 500 Items in V1.");
  }
}

export const list = query({
  args: { workspaceId: v.id("workspaces") },
  returns: v.array(itemView),
  handler: async (ctx, args) => {
    const access = await findWorkspaceAccess(ctx, args.workspaceId);
    if (!access) return [];
    const [items, areaIds] = await Promise.all([
      ctx.db
        .query("items")
        .withIndex("by_workspaceId_and_archived", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("archived", false),
        )
        .take(500),
      visibleAreaIds(ctx, args.workspaceId),
    ]);
    const visible = items.filter(
      (item) => item.areaId === null || areaIds.has(item.areaId),
    );
    return await Promise.all(visible.map((item) => itemWithTags(ctx, item)));
  },
});

export const listArchived = query({
  args: { workspaceId: v.id("workspaces") },
  returns: v.array(itemView),
  handler: async (ctx, args) => {
    if (!(await findWorkspaceAccess(ctx, args.workspaceId))) return [];
    const items = await ctx.db
      .query("items")
      .withIndex("by_workspaceId_and_archived", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("archived", true),
      )
      .take(500);
    return await Promise.all(items.map((item) => itemWithTags(ctx, item)));
  },
});

export const linkItem = mutation({
  args: {
    itemId: v.id("items"),
    expectedUpdatedAt: v.number(),
    change: v.union(
      v.object({ kind: v.literal("reference"), value: v.string() }),
      v.object({
        kind: relationKind,
        target: v.id("items"),
        remove: v.boolean(),
      }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { itemId, expectedUpdatedAt, change }) => {
    const { workspace, item } = await requireItemOwner(ctx, itemId);
    if (
      workspace.shared ||
      workspace.archived ||
      item.archived ||
      item.updatedAt !== expectedUpdatedAt
    )
      throw new Error(
        "Choose an active personal item and refresh before editing links.",
      );
    const updatedAt = Math.max(Date.now(), item.updatedAt + 1);
    if (change.kind === "reference") {
      const value = change.value.trim();
      if (value) {
        let url: URL;
        try {
          url = new URL(value);
        } catch {
          throw new Error("Enter a valid web address.");
        }
        if (
          !["https:", "http:"].includes(url.protocol) ||
          url.username ||
          url.password ||
          value.length > 2048
        )
          throw new Error(
            "Enter a public HTTP or HTTPS address without credentials.",
          );
      }
      await ctx.db.patch("items", itemId, {
        referenceUrl: value || undefined,
        updatedAt,
      });
    } else {
      const relations = (item.relations ?? []).filter(
        (r) => r.kind !== change.kind || r.target !== change.target,
      );
      if (!change.remove) {
        const target = await ctx.db.get("items", change.target);
        if (
          !target ||
          target.workspaceId !== workspace._id ||
          target.archived ||
          target._id === itemId
        )
          throw new Error("Choose another active item in this workspace.");
        if (relations.length >= 30)
          throw new Error("An item can have up to 30 links.");
        if (change.kind === "blockedBy") {
          if (item.type !== "Task" || target.type !== "Task")
            throw new Error("Only tasks can block each other.");
          const tasks = await ctx.db
            .query("items")
            .withIndex("by_workspaceId", (q) =>
              q.eq("workspaceId", workspace._id),
            )
            .collect();
          const graph = new Map(tasks.map((t) => [t._id, t.relations ?? []]));
          const stack = [change.target],
            seen = new Set<string>();
          while (stack.length) {
            const next = stack.pop()!;
            if (next === itemId)
              throw new Error("This dependency would create a cycle.");
            if (seen.has(next)) continue;
            seen.add(next);
            for (const r of graph.get(next) ?? [])
              if (r.kind === "blockedBy") stack.push(r.target);
          }
        }
        relations.push({ kind: change.kind, target: change.target });
      }
      await ctx.db.patch("items", itemId, { relations, updatedAt });
    }
    return null;
  },
});

export const exportArea = query({
  args: { areaId: v.id("areas") },
  handler: async (ctx, { areaId }) => {
    const { workspace, area } = await requireAreaOwner(ctx, areaId);
    if (workspace.shared) throw new Error("Choose a personal Area.");
    const rows = await ctx.db
      .query("items")
      .withIndex("by_workspaceId_and_areaId", (q) =>
        q.eq("workspaceId", workspace._id).eq("areaId", areaId),
      )
      .collect();
    const ids = new Set(rows.map((r) => r._id));
    return {
      version: 1,
      area: {
        ...area,
        board: area.board
          ? {
              ...area.board,
              order: area.board.order.filter((id) => ids.has(id)),
            }
          : undefined,
      },
      items: await Promise.all(rows.map((row) => itemWithTags(ctx, row))),
    };
  },
});

export const listByArea = query({
  args: { areaId: v.id("areas") },
  returns: v.array(itemView),
  handler: async (ctx, args) => {
    const area = await ctx.db.get("areas", args.areaId);
    if (
      !area ||
      area.archived ||
      !(await findWorkspaceAccess(ctx, area.workspaceId))
    )
      return [];
    const items = await ctx.db
      .query("items")
      .withIndex("by_areaId_and_archived", (q) =>
        q.eq("areaId", area._id).eq("archived", false),
      )
      .take(500);
    return await Promise.all(items.map((item) => itemWithTags(ctx, item)));
  },
});

export const listAgenda = query({
  args: {
    workspaceId: v.id("workspaces"),
    date: v.string(),
    includeOverdue: v.optional(v.boolean()),
  },
  returns: v.array(itemView),
  handler: async (ctx, { workspaceId, date, includeOverdue }) => {
    if (!(await findWorkspaceAccess(ctx, workspaceId))) return [];
    const today = cleanDueDate(date);
    if (!today) return [];
    const areaIds = await visibleAreaIds(ctx, workspaceId);
    const visible = (item: Doc<"items">) =>
      item.areaId === null || areaIds.has(item.areaId);
    const monday = new Date(today + "T00:00:00Z");
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const start = monday.toISOString().slice(0, 10);
    const nextMonday = new Date(monday);
    nextMonday.setUTCDate(monday.getUTCDate() + 7);
    const end = nextMonday.toISOString().slice(0, 10);
    const overdue = ctx.db
      .query("items")
      .withIndex("by_workspaceId_and_dueDate", (q) =>
        q.eq("workspaceId", workspaceId).gt("dueDate", "").lt("dueDate", start),
      )
      .order("desc")
      .filter((q) =>
        q.and(
          q.eq(q.field("archived"), false),
          q.eq(q.field("type"), "Task"),
          q.neq(q.field("status"), "Done"),
        ),
      );
    const schedule = ctx.db
      .query("items")
      .withIndex("by_workspaceId_and_dueDate", (q) =>
        q
          .eq("workspaceId", workspaceId)
          .gte("dueDate", start)
          .lt("dueDate", end),
      )
      .filter((q) => q.eq(q.field("archived"), false));
    const [past, next] = await Promise.all([
      includeOverdue ? overdue.take(500) : [],
      schedule.take(500),
    ]);
    return Promise.all(
      [...past, ...next].filter(visible).map((item) => itemWithTags(ctx, item)),
    );
  },
});

export const listAreaRange = query({
  args: {
    areaId: v.id("areas"),
    fromDate: v.string(),
    toDate: v.string(),
  },
  returns: v.array(itemView),
  handler: async (ctx, args) => {
    const area = await ctx.db.get("areas", args.areaId);
    if (
      !area ||
      area.archived ||
      !(await findWorkspaceAccess(ctx, area.workspaceId))
    )
      return [];
    const fromDate = cleanDueDate(args.fromDate);
    const toDate = cleanDueDate(args.toDate);
    if (!fromDate || !toDate || fromDate > toDate) {
      throw new Error("Choose a valid calendar range.");
    }
    const items = await ctx.db
      .query("items")
      .withIndex("by_areaId_and_dueDate", (q) =>
        q
          .eq("areaId", area._id)
          .gte("dueDate", fromDate)
          .lte("dueDate", toDate),
      )
      .take(500);
    return await Promise.all(
      items
        .filter((item) => !item.archived)
        .map((item) => itemWithTags(ctx, item)),
    );
  },
});

export const search = query({
  args: {
    workspaceId: v.id("workspaces"),
    searchTerm: v.string(),
    limit: v.optional(v.number()),
  },
  returns: v.array(itemView),
  handler: async (ctx, args) => {
    if (!(await findWorkspaceAccess(ctx, args.workspaceId))) return [];
    const searchTerm = args.searchTerm.trim();
    if (!searchTerm) return [];
    const limit = Math.max(1, Math.min(Math.floor(args.limit ?? 40), 60));
    const [items, areaIds] = await Promise.all([
      ctx.db
        .query("items")
        .withSearchIndex("search_title", (q) =>
          q
            .search("title", searchTerm)
            .eq("workspaceId", args.workspaceId)
            .eq("archived", false),
        )
        .take(limit),
      visibleAreaIds(ctx, args.workspaceId),
    ]);
    return await Promise.all(
      items
        .filter((item) => item.areaId === null || areaIds.has(item.areaId))
        .map((item) => itemWithTags(ctx, item)),
    );
  },
});

export const get = query({
  args: { itemId: v.id("items") },
  returns: itemView,
  handler: async (ctx, args) => {
    const { item } = await requireItemAccess(ctx, args.itemId);
    return await itemWithTags(ctx, item);
  },
});

export const quickCapture = mutation({
  args: { workspaceId: v.id("workspaces"), title: v.string() },
  returns: v.id("items"),
  handler: async (ctx, args) => {
    const { workspace } = await requireWorkspaceOwner(ctx, args.workspaceId);
    if (workspace.shared || workspace.archived)
      throw new Error("Choose a private Workspace for quick capture.");
    await requireItemCapacity(ctx, args.workspaceId);
    const now = Date.now();
    const itemId = await ctx.db.insert("items", {
      workspaceId: args.workspaceId,
      title: cleanTitle(args.title),
      areaId: null,
      parentId: null,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
    await queueAutomationEvent(
      ctx,
      args.workspaceId,
      "created",
      `created:${itemId}`,
      { itemId },
    );
    return itemId;
  },
});

async function snapshot(ctx: MutationCtx, item: Doc<"items">, reason: string) {
  const { workspaceId, title, description, status, priority, dueDate } = item;
  await ctx.db.insert("itemRevisions", {
    workspaceId,
    itemId: item._id,
    title,
    description,
    status,
    priority,
    dueDate,
    at: Date.now(),
    reason,
  });
}

export const history = query({
  args: { itemId: v.id("items") },
  handler: async (ctx, { itemId }) => {
    const { workspace } = await requireItemOwner(ctx, itemId);
    if (workspace.shared) throw new Error("Personal items only.");
    return ctx.db
      .query("itemRevisions")
      .withIndex("by_itemId", (q) => q.eq("itemId", itemId))
      .order("desc")
      .take(50);
  },
});

export const moveOnBoard = mutation({
  args: {
    swim: v.optional(
      v.object({
        by: v.union(v.literal("Priority"), v.literal("Tag")),
        key: v.string(),
      }),
    ),
    areaId: v.id("areas"),
    itemId: v.id("items"),
    laneId: v.string(),
    before: v.optional(v.id("items")),
    expectedUpdatedAt: v.number(),
    revision: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { workspace, area } = await requireAreaOwner(ctx, args.areaId);
    if (area.archived || workspace.archived || workspace.shared)
      throw new Error("Choose an active personal Area.");
    const board = area.board ?? { lanes: defaults, order: [], revision: 0 };
    const lane = board.lanes.find((l) => l.id === args.laneId);
    if (!lane || board.revision !== args.revision)
      throw new Error("Board changed. Try the move again.");
    const item = await ctx.db.get("items", args.itemId);
    if (
      !item ||
      item.workspaceId !== workspace._id ||
      item.areaId !== area._id ||
      item.archived ||
      item.type !== "Task" ||
      item.updatedAt !== args.expectedUpdatedAt
    )
      throw new Error("Task changed or unavailable.");
    const rows = await ctx.db
      .query("items")
      .withIndex("by_areaId_and_archived", (q) =>
        q.eq("areaId", area._id).eq("archived", false),
      )
      .collect();
    const visible = rows.filter(
      (r) =>
        r.workspaceId === workspace._id &&
        r.type === "Task" &&
        r._id !== item._id,
    );
    const ids = new Set(visible.map((row) => row._id));
    const order = board.order.filter((id) => ids.delete(id)).concat([...ids]);
    if (args.before) {
      if (
        !visible.some(
          (r) => r._id === args.before && laneOf(r, board.lanes) === lane.id,
        )
      )
        throw new Error("Drop target changed.");
      order.splice(order.indexOf(args.before), 0, item._id);
    } else order.push(item._id);
    const now = Date.now();
    await snapshot(ctx, item, "Moved to " + lane.name);
    const assignment: { priority?: 1 | 2 | 3 } = {};
    if (args.swim) {
      const { by, key } = args.swim;
      if (by === "Priority") {
        if (!["", "1", "2", "3"].includes(key))
          throw Error("Invalid priority.");
        assignment.priority = key ? (Number(key) as 1 | 2 | 3) : undefined;
      } else {
        const { tags } = await itemWithTags(ctx, item);
        if (key !== (tags[0] ?? "")) {
          if (!key && tags.length > 1)
            throw Error("Remove extra tags before moving to Untagged.");
          await setItemTags(
            ctx,
            item._id,
            workspace._id,
            key ? [key, ...tags.slice(1)] : [],
          );
        }
      }
    }
    await ctx.db.patch("areas", area._id, {
      board: { ...board, order, revision: board.revision + 1 },
    });
    await ctx.db.patch("items", item._id, {
      ...assignment,
      boardLaneId: lane.id,
      status: lane.status,
      completedAt:
        lane.status === "Done" ? (item.completedAt ?? now) : undefined,
      updatedAt: now,
    });
    if ((item.status === "Done") !== (lane.status === "Done"))
      await recordCompletion(ctx, item, lane.status === "Done", now);
    return null;
  },
});

export const create = mutation({
  args: {
    boardLaneId: v.optional(v.string()),
    workspaceId: v.id("workspaces"),
    ...itemInput,
    assignees: v.optional(v.array(v.id("profiles"))),
  },
  returns: v.id("items"),
  handler: async (ctx, args) => {
    const { workspace, profile, role } = await requireWorkspaceAccess(
      ctx,
      args.workspaceId,
    );
    if (workspace.archived) throw new Error("Restore the Workspace first.");
    if (
      workspace.shared &&
      (!args.type || args.type === "Expense" || args.type === "Income")
    ) {
      throw new Error("Choose Task, Note, or Event for shared Workspaces.");
    }
    const assignees = [...new Set(args.assignees ?? [])];
    if (assignees.length) {
      if (!workspace.shared || args.type !== "Task" || assignees.length > 50)
        throw new Error("Choose up to 50 assignees for a shared task.");
      requireWorkspaceManager(role);
      for (const id of assignees) {
        const assignee = await ctx.db.get("profiles", id);
        if (!assignee || !(await workspaceRole(ctx, workspace, assignee)))
          throw new Error("Choose current workspace members.");
      }
    }
    await requireItemCapacity(ctx, args.workspaceId);
    let areaId = args.areaId;
    let parentId = args.parentId;
    if (parentId) {
      const { item: parent } = await requireItemAccess(ctx, parentId);
      if (
        parent.workspaceId !== args.workspaceId ||
        parent.parentId ||
        parent.archived
      ) {
        throw new Error("Choose a top-level active parent Item.");
      }
      areaId = parent.areaId;
    }
    await validateLocation(ctx, args.workspaceId, areaId, args.type);
    const now = Date.now();
    const fields = normalizedFields({ ...args, areaId, parentId });
    if (args.boardLaneId !== undefined) {
      const area = areaId && (await ctx.db.get("areas", areaId));
      if (
        !area ||
        workspace.shared ||
        fields.type !== "Task" ||
        !(area.board?.lanes ?? defaults).some(
          (l) => l.id === args.boardLaneId && l.status === fields.status,
        )
      )
        throw new Error("Choose a matching personal task lane.");
    }
    const itemId = await ctx.db.insert("items", {
      boardLaneId: args.boardLaneId,
      workspaceId: args.workspaceId,
      areaId,
      parentId,
      archived: false,
      createdAt: now,
      updatedAt: now,
      ...fields,
      status: workspace.shared && args.type === "Task" ? "Todo" : fields.status,
      sharedCompletion:
        workspace.shared && args.type === "Task"
          ? assignees.length === 1
            ? "single"
            : "all"
          : undefined,
      completedAt:
        !workspace.shared && fields.status === "Done" ? now : undefined,
    });
    for (const profileId of assignees)
      await ctx.db.insert("taskAssignments", {
        itemId,
        workspaceId: workspace._id,
        profileId,
        state: "pending",
      });
    await setItemTags(ctx, itemId, args.workspaceId, args.tags);
    await queueAutomationEvent(
      ctx,
      workspace._id,
      "created",
      `created:${itemId}`,
      { itemId },
    );
    if (!workspace.shared && fields.status === "Done")
      await recordCompletion(
        ctx,
        { _id: itemId, workspaceId: workspace._id },
        true,
        now,
      );
    if (workspace.shared)
      await recordActivity(
        ctx,
        workspace._id,
        "Created item",
        profile._id,
        itemId,
      );
    return itemId;
  },
});

export const update = mutation({
  args: {
    itemId: v.id("items"),
    expectedUpdatedAt: v.number(),
    ...itemInput,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { item, workspace, profile } = await requireItemAccess(
      ctx,
      args.itemId,
    );
    if (workspace.archived || item.archived)
      throw new Error("Restore the Item first.");
    if (
      workspace.shared &&
      (!args.type || args.type === "Expense" || args.type === "Income")
    ) {
      throw new Error("Choose Task, Note, or Event for shared Workspaces.");
    }
    if (
      workspace.shared &&
      item.type === "Task" &&
      args.type !== "Task" &&
      (await assignmentsFor(ctx, item._id)).some(
        (row) => row.state !== "waived",
      )
    ) {
      throw new Error("Remove assignments before changing the Task type.");
    }
    if (item.updatedAt !== args.expectedUpdatedAt) {
      throw new Error("This Item changed elsewhere. Reopen it and try again.");
    }
    const currentFamily = await family(ctx, item);
    let areaId = args.areaId;
    let parentId = args.parentId;

    if (item.parentId && areaId !== item.areaId) {
      if (areaId !== null) {
        throw new Error("Move the parent Item to move this family.");
      }
      parentId = null;
    }
    const ownChildren = item.parentId ? [] : currentFamily.children;

    if (ownChildren.length > 0 && parentId) {
      throw new Error("An Item with children cannot become a child.");
    }
    if (parentId) {
      const { item: parent } = await requireItemAccess(ctx, parentId);
      if (
        parent._id === item._id ||
        parent.workspaceId !== item.workspaceId ||
        parent.parentId ||
        parent.archived
      ) {
        throw new Error("Choose a top-level active parent Item.");
      }
      areaId = parent.areaId;
    }
    await validateLocation(ctx, item.workspaceId, areaId, args.type);
    const now = Date.now();
    const fields = normalizedFields({ ...args, areaId, parentId });
    const status =
      workspace.shared && args.type === "Task"
        ? (item.status ?? "Todo")
        : fields.status;
    const settled =
      fields.financialState === "Spent" || fields.financialState === "Received";
    const wasSettled =
      item.financialState === "Spent" || item.financialState === "Received";
    if (!workspace.shared) await snapshot(ctx, item, "Edited item");
    await ctx.db.patch("items", item._id, {
      areaId,
      boardLaneId:
        areaId === item.areaId && status === item.status && args.type === "Task"
          ? item.boardLaneId
          : undefined,
      parentId,
      updatedAt: now,
      ...fields,
      status,
      completedAt:
        status === "Done" || settled
          ? (item.completedAt ??
            (item.status === "Done" || wasSettled ? undefined : now))
          : undefined,
      sharedCompletion:
        workspace.shared && args.type === "Task"
          ? (item.sharedCompletion ?? "all")
          : undefined,
      ...(item.dueDate !== fields.dueDate
        ? { startsAt: undefined, endsAt: undefined }
        : {}),
    });
    if (!item.parentId && areaId !== item.areaId) {
      for (const child of currentFamily.children) {
        await ctx.db.patch("items", child._id, {
          areaId,
          boardLaneId: undefined,
          updatedAt: now,
        });
      }
    }
    await setItemTags(ctx, item._id, item.workspaceId, args.tags);
    if (!workspace.shared && (status === "Done") !== (item.status === "Done"))
      await recordCompletion(ctx, item, status === "Done", now);
    if (workspace.shared)
      await recordActivity(
        ctx,
        workspace._id,
        item.dueDate !== fields.dueDate ? "Changed deadline" : "Updated item",
        profile._id,
        item._id,
      );
    return null;
  },
});

export const setTaskDone = mutation({
  args: { itemId: v.id("items"), done: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { item, workspace, profile } = await requireItemAccess(
      ctx,
      args.itemId,
    );
    if (item.type !== "Task") throw new Error("Only Tasks can be completed.");
    if (workspace.shared) {
      if (
        workspace.archived ||
        item.archived ||
        (item.areaId && (await ctx.db.get("areas", item.areaId))?.archived)
      ) {
        throw new Error("Restore the Task first.");
      }
      const assigned = (await assignmentsFor(ctx, item._id)).find(
        (row) =>
          row.profileId === profile._id &&
          (row.state === "pending" || row.state === "done"),
      );
      if (!assigned)
        throw new Error("Only an assignee can complete their part.");
      if (!args.done && item.status === "Done")
        throw new Error("Reopen the shared Task from its assignments.");
      if ((assigned.state === "done") === args.done) return null;
      await ctx.db.patch("taskAssignments", assigned._id, {
        state: args.done ? "done" : "pending",
        completedAt: args.done ? Date.now() : undefined,
      });
      await refreshSharedCompletion(ctx, item);
      await recordActivity(
        ctx,
        workspace._id,
        args.done ? "Completed an assignment" : "Reopened an assignment",
        profile._id,
        item._id,
      );
      return null;
    }
    if ((item.status === "Done") === args.done) return null;
    await snapshot(ctx, item, args.done ? "Completed" : "Reopened");
    await ctx.db.patch("items", item._id, {
      status: args.done ? "Done" : "Todo",
      boardLaneId: undefined,
      completedAt: args.done ? Date.now() : undefined,
      updatedAt: Date.now(),
    });
    await recordCompletion(ctx, item, args.done, Date.now());
    return null;
  },
});

export const setArchived = mutation({
  args: { itemId: v.id("items"), archived: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { item } = await requireItemOwner(ctx, args.itemId);
    const { root, children } = await family(ctx, item);
    const members =
      item.parentId && (args.archived || !root.archived)
        ? [item]
        : [root, ...children];
    const now = Date.now();
    for (const member of members) {
      await ctx.db.patch("items", member._id, {
        archived: args.archived,
        updatedAt: now,
      });
    }
    return null;
  },
});

export const removalImpact = query({
  args: { itemId: v.id("items") },
  returns: v.object({
    rootId: v.id("items"),
    rootTitle: v.string(),
    itemCount: v.number(),
  }),
  handler: async (ctx, args) => {
    await requireProfile(ctx);
    const item = await ctx.db.get("items", args.itemId);
    if (!item) {
      return {
        rootId: args.itemId,
        rootTitle: "",
        itemCount: 0,
      };
    }
    await requireWorkspaceOwner(ctx, item.workspaceId);
    const { root, children } = await family(ctx, item);
    const target = item.parentId ? item : root;
    const members = item.parentId ? [item] : [root, ...children];
    return {
      rootId: target._id,
      rootTitle: target.title,
      itemCount: members.length,
    };
  },
});

export const remove = mutation({
  args: { itemId: v.id("items"), confirmation: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { item } = await requireItemOwner(ctx, args.itemId);
    const { root, children } = await family(ctx, item);
    const target = item.parentId ? item : root;
    const members = item.parentId ? [item] : [root, ...children];
    if (members.some((member) => !member.archived)) {
      throw new Error(
        item.parentId
          ? "Archive this Item before deleting it."
          : "Archive this Item family before deleting it.",
      );
    }
    if (args.confirmation.trim() !== target.title) {
      throw new Error("Type the Item title exactly to confirm deletion.");
    }
    for (const member of members) {
      if (members.length <= 10) {
        const links = await ctx.db
          .query("itemTags")
          .withIndex("by_itemId", (q) => q.eq("itemId", member._id))
          .take(100);
        for (const link of links) await ctx.db.delete("itemTags", link._id);
      }
      await ctx.db.delete("items", member._id);
    }
    await ctx.scheduler.runAfter(0, internal.maintenance.deletedItems, {
      itemIds: members.map((item) => item._id),
    });
    return null;
  },
});
