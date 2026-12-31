import { defineSchema, defineTable } from "convex/server";
import { itemRelations } from "./lib/validators";
import { v } from "convex/values";
import {
  boardConfig,
  checkInPlan,
  financialState,
  itemStatus,
  itemType,
} from "./lib/validators";

export default defineSchema({
  waitlist: defineTable({
    name: v.string(),
    email: v.string(),
    createdAt: v.number(),
  }).index("by_email", ["email"]),

  profiles: defineTable({
    authUserId: v.string(),
    username: v.optional(v.string()),
    normalizedUsername: v.optional(v.string()),
    email: v.optional(v.string()),
    isAnonymous: v.boolean(),
    role: v.union(v.literal("user"), v.literal("admin")),
    suspended: v.boolean(),
    activeWorkspaceId: v.optional(v.id("workspaces")),
    usernameChangedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_authUserId", ["authUserId"])
    .index("by_normalizedUsername", ["normalizedUsername"])
    .index("by_role", ["role"]),

  workspaces: defineTable({
    ownerId: v.optional(v.id("profiles")),
    shared: v.optional(v.boolean()),
    timezone: v.optional(v.string()),
    name: v.string(),
    archived: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_ownerId_and_archived", ["ownerId", "archived"]),

  areas: defineTable({
    // Existing local records can retain legacy values. No new writes.
    repository: v.optional(v.string()),
    checkIn: v.optional(checkInPlan),
    board: v.optional(boardConfig),
    workspaceId: v.id("workspaces"),
    name: v.string(),
    icon: v.string(),
    color: v.string(),
    description: v.optional(v.string()),
    archived: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_workspaceId", ["workspaceId"])
    .index("by_workspaceId_and_archived", ["workspaceId", "archived"]),

  itemRevisions: defineTable({
    workspaceId: v.id("workspaces"),
    itemId: v.id("items"),
    at: v.number(),
    title: v.string(),
    description: v.optional(v.string()),
    status: v.optional(itemStatus),
    priority: v.optional(v.number()),
    dueDate: v.optional(v.string()),
    reason: v.string(),
  })
    .index("by_itemId", ["itemId"])
    .index("by_workspaceId", ["workspaceId"]),

  items: defineTable({
    relations: v.optional(itemRelations),
    // Keep old personal metadata readable for existing records and exports.
    workState: v.optional(v.union(v.literal("Working"), v.literal("Blocked"))),
    commitId: v.optional(v.string()),
    boardLaneId: v.optional(v.string()),
    workspaceId: v.id("workspaces"),
    title: v.string(),
    areaId: v.union(v.id("areas"), v.null()),
    type: v.optional(itemType),
    status: v.optional(itemStatus),
    priority: v.optional(v.union(v.literal(1), v.literal(2), v.literal(3))),
    dueDate: v.optional(v.string()),
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    eventMemberId: v.optional(v.id("profiles")),
    completedAt: v.optional(v.number()),
    sharedCompletion: v.optional(
      v.union(v.literal("all"), v.literal("single")),
    ),
    goalId: v.optional(v.id("goals")),
    automationGenerated: v.optional(v.boolean()),
    referenceUrl: v.optional(v.string()),
    amount: v.optional(v.number()),
    financialState: v.optional(financialState),
    description: v.optional(v.string()),
    parentId: v.union(v.id("items"), v.null()),
    archived: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_workspaceId", ["workspaceId"])
    .index("by_workspaceId_and_areaId", ["workspaceId", "areaId"])
    .index("by_workspaceId_and_archived", ["workspaceId", "archived"])
    .index("by_areaId_and_archived", ["areaId", "archived"])
    .index("by_parentId", ["parentId"])
    .index("by_workspaceId_and_dueDate", ["workspaceId", "dueDate"])
    .index("by_areaId_and_dueDate", ["areaId", "dueDate"])
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["workspaceId", "archived"],
    }),

  workspaceMembers: defineTable({
    workspaceId: v.id("workspaces"),
    profileId: v.id("profiles"),
    role: v.union(v.literal("member"), v.literal("manager")),
    color: v.string(),
    joinedAt: v.number(),
    availability: v.optional(
      v.union(v.literal("free"), v.literal("busy"), v.literal("open")),
    ),
  })
    .index("by_workspaceId_and_profileId", ["workspaceId", "profileId"])
    .index("by_profileId", ["profileId"]),

  workspaceInvites: defineTable({
    workspaceId: v.id("workspaces"),
    profileId: v.id("profiles"),
    role: v.union(v.literal("member"), v.literal("manager")),
    expiresAt: v.number(),
  })
    .index("by_workspaceId_and_profileId", ["workspaceId", "profileId"])
    .index("by_profileId", ["profileId"]),

  taskAssignments: defineTable({
    workspaceId: v.id("workspaces"),
    itemId: v.id("items"),
    profileId: v.id("profiles"),
    state: v.union(
      v.literal("pending"),
      v.literal("done"),
      v.literal("vacant"),
      v.literal("waived"),
    ),
    completedAt: v.optional(v.number()),
  })
    .index("by_itemId", ["itemId"])
    .index("by_workspaceId_and_profileId", ["workspaceId", "profileId"]),

  workspaceActivity: defineTable({
    workspaceId: v.id("workspaces"),
    actorId: v.optional(v.id("profiles")),
    itemId: v.optional(v.id("items")),
    kind: v.string(),
    at: v.number(),
  }).index("by_workspaceId_and_at", ["workspaceId", "at"]),

  progressGrants: defineTable({
    workspaceId: v.id("workspaces"),
    profileId: v.id("profiles"),
    sourceWorkspaceId: v.id("workspaces"),
    shareHistory: v.optional(v.boolean()),
  })
    .index("by_workspaceId_and_profileId", ["workspaceId", "profileId"])
    .index("by_sourceWorkspaceId", ["sourceWorkspaceId"]),

  itemShares: defineTable({
    workspaceId: v.id("workspaces"),
    profileId: v.id("profiles"),
    sourceItemId: v.id("items"),
    includeDescription: v.boolean(),
    includeDate: v.boolean(),
  })
    .index("by_workspaceId_and_profileId", ["workspaceId", "profileId"])
    .index("by_sourceItemId", ["sourceItemId"]),

  taskTransfers: defineTable({
    workspaceId: v.id("workspaces"),
    profileId: v.id("profiles"),
    requestId: v.string(),
    mode: v.union(v.literal("copy"), v.literal("move"), v.literal("link")),
  }).index("by_workspaceId_and_profileId_and_requestId", [
    "workspaceId",
    "profileId",
    "requestId",
  ]),

  workspaceComments: defineTable({
    workspaceId: v.id("workspaces"),
    itemId: v.id("items"),
    authorId: v.id("profiles"),
    replyTo: v.optional(v.id("workspaceComments")),
    body: v.string(),
    mentions: v.array(v.id("profiles")),
    url: v.optional(v.string()),
    attachment: v.optional(
      v.object({ name: v.string(), contentType: v.string(), data: v.string() }),
    ),
    createdAt: v.number(),
  })
    .index("by_itemId_and_createdAt", ["itemId", "createdAt"])
    .index("by_workspaceId", ["workspaceId"]),

  focusSessions: defineTable({
    workspaceId: v.id("workspaces"),
    hostId: v.id("profiles"),
    itemId: v.optional(v.id("items")),
    title: v.string(),
    startsAt: v.number(),
    minutes: v.number(),
    endedAt: v.optional(v.number()),
  }).index("by_workspaceId_and_startsAt", ["workspaceId", "startsAt"]),

  focusParticipants: defineTable({
    workspaceId: v.id("workspaces"),
    sessionId: v.id("focusSessions"),
    profileId: v.id("profiles"),
    joinedAt: v.optional(v.number()),
    leftAt: v.optional(v.number()),
  })
    .index("by_sessionId_and_profileId", ["sessionId", "profileId"])
    .index("by_workspaceId_and_profileId", ["workspaceId", "profileId"]),

  assistantUsage: defineTable({
    profileId: v.id("profiles"),
    at: v.number(),
  }).index("by_profileId", ["profileId"]),

  goals: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
    unit: v.string(),
    target: v.number(),
    dueDate: v.optional(v.string()),
    parentId: v.optional(v.id("goals")),
    ownerId: v.id("profiles"),
    closed: v.boolean(),
    createdAt: v.number(),
    targetHistory: v.optional(
      v.array(v.object({ target: v.number(), at: v.number() })),
    ),
  }).index("by_workspaceId", ["workspaceId"]),

  habits: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
    unit: v.string(),
    target: v.number(),
    daysPerWeek: v.number(),
    goalIds: v.array(v.id("goals")),
    ownerId: v.id("profiles"),
    archived: v.boolean(),
    targetHistory: v.optional(
      v.array(
        v.object({
          target: v.number(),
          daysPerWeek: v.number(),
          date: v.string(),
        }),
      ),
    ),
  }).index("by_workspaceId", ["workspaceId"]),

  goalActivities: defineTable({
    workspaceId: v.id("workspaces"),
    profileId: v.id("profiles"),
    activityKey: v.string(),
    habitId: v.optional(v.id("habits")),
    goalIds: v.array(v.id("goals")),
    itemId: v.optional(v.id("items")),
    date: v.string(),
    unit: v.string(),
    value: v.number(),
    mode: v.optional(v.union(v.literal("increment"), v.literal("absolute"))),
    voided: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_workspaceId_and_activityKey", ["workspaceId", "activityKey"])
    .index("by_workspaceId_and_date", ["workspaceId", "date"]),

  activityRevisions: defineTable({
    workspaceId: v.id("workspaces"),
    activityId: v.id("goalActivities"),
    previous: v.number(),
    current: v.number(),
    voided: v.boolean(),
    actorId: v.id("profiles"),
    at: v.number(),
  })
    .index("by_activityId", ["activityId"])
    .index("by_workspaceId", ["workspaceId"]),

  habitDayMarks: defineTable({
    workspaceId: v.id("workspaces"),
    habitId: v.id("habits"),
    profileId: v.id("profiles"),
    date: v.string(),
    state: v.union(v.literal("rest"), v.literal("skip")),
  })
    .index("by_habitId_and_profileId_and_date", [
      "habitId",
      "profileId",
      "date",
    ])
    .index("by_workspaceId", ["workspaceId"]),

  completionEvents: defineTable({
    workspaceId: v.id("workspaces"),
    itemId: v.id("items"),
    at: v.number(),
    done: v.boolean(),
  }).index("by_workspaceId_and_at", ["workspaceId", "at"]),

  recurrenceSchedules: defineTable({
    workspaceId: v.id("workspaces"),
    itemId: v.id("items"),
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
    scanAt: v.optional(v.number()),
    nextDate: v.optional(v.string()),
    currentItemId: v.optional(v.id("items")),
    state: v.union(
      v.literal("active"),
      v.literal("paused"),
      v.literal("ended"),
    ),
    error: v.optional(v.string()),
  })
    .index("by_workspaceId_and_itemId", ["workspaceId", "itemId"])
    .index("by_state_and_scanAt", ["state", "scanAt"]),

  recurrenceOccurrences: defineTable({
    workspaceId: v.id("workspaces"),
    scheduleId: v.id("recurrenceSchedules"),
    itemId: v.id("items"),
    date: v.string(),
    state: v.union(
      v.literal("pending"),
      v.literal("done"),
      v.literal("skipped"),
    ),
    completedAt: v.optional(v.number()),
  })
    .index("by_scheduleId_and_date", ["scheduleId", "date"])
    .index("by_itemId", ["itemId"])
    .index("by_workspaceId", ["workspaceId"]),

  automationRules: defineTable({
    workspaceId: v.id("workspaces"),
    ownerId: v.id("profiles"),
    name: v.string(),
    trigger: v.union(
      v.literal("scheduled"),
      v.literal("created"),
      v.literal("completed"),
      v.literal("due"),
      v.literal("inactive"),
      v.literal("goal"),
      v.literal("habit"),
    ),
    action: v.union(
      v.literal("reminder"),
      v.literal("task"),
      v.literal("priority"),
    ),
    interval: v.number(),
    title: v.string(),
    areaId: v.optional(v.id("areas")),
    typeFilter: v.optional(itemType),
    statusFilter: v.optional(itemStatus),
    tagFilters: v.optional(v.array(v.string())),
    nextRunAt: v.optional(v.number()),
    enabled: v.boolean(),
  })
    .index("by_workspaceId", ["workspaceId"])
    .index("by_enabled_and_nextRunAt", ["enabled", "nextRunAt"]),

  automationRuns: defineTable({
    workspaceId: v.id("workspaces"),
    ruleId: v.id("automationRules"),
    eventKey: v.string(),
    itemId: v.optional(v.id("items")),
    sourceDate: v.optional(v.string()),
    goalId: v.optional(v.id("goals")),
    habitId: v.optional(v.id("habits")),
    progressProfileId: v.optional(v.id("profiles")),
    attempts: v.number(),
    at: v.number(),
    nextAttempt: v.number(),
    state: v.union(
      v.literal("queued"),
      v.literal("done"),
      v.literal("failed"),
      v.literal("cancelled"),
    ),
    error: v.optional(v.string()),
  })
    .index("by_ruleId_and_eventKey", ["ruleId", "eventKey"])
    .index("by_state_and_nextAttempt", ["state", "nextAttempt"])
    .index("by_workspaceId_and_at", ["workspaceId", "at"]),

  tags: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    normalizedName: v.string(),
    createdAt: v.number(),
  })
    .index("by_workspaceId", ["workspaceId"])
    .index("by_workspaceId_and_normalizedName", [
      "workspaceId",
      "normalizedName",
    ]),

  itemTags: defineTable({
    workspaceId: v.id("workspaces"),
    itemId: v.id("items"),
    tagId: v.id("tags"),
    createdAt: v.number(),
  })
    .index("by_itemId", ["itemId"])
    .index("by_tagId", ["tagId"])
    .index("by_workspaceId_and_itemId", ["workspaceId", "itemId"])
    .index("by_workspaceId_and_tagId", ["workspaceId", "tagId"]),
});
