import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { QueryCtx } from "../convex/_generated/server";
import schema from "../convex/schema";

vi.mock("../convex/auth", () => {
  const user = async (ctx: QueryCtx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity ? { _id: identity.subject } : null;
  };
  return { authComponent: { getAuthUser: user, safeGetAuthUser: user } };
});

const modules = import.meta.glob("../convex/**/*.ts");

describe("Item visibility at Workspace capacity", () => {
  test("active, archived, Area and Agenda queries include records beyond old limits", async () => {
    const t = convexTest(schema, modules);
    const { workspaceId, areaId, ids } = await t.run(async (ctx) => {
      const now = Date.now();
      const ownerId = await ctx.db.insert("profiles", {
        authUserId: "owner",
        isAnonymous: false,
        role: "user",
        suspended: false,
        createdAt: now,
        updatedAt: now,
      });
      const workspaceId = await ctx.db.insert("workspaces", {
        ownerId,
        name: "Personal",
        createdAt: now,
        updatedAt: now,
      });
      const areaId = await ctx.db.insert("areas", {
        workspaceId,
        name: "Health",
        icon: "folder",
        color: "purple",
        archived: false,
        createdAt: now,
        updatedAt: now,
      });
      const ids = [];
      for (let i = 0; i < 500; i++) {
        ids.push(
          await ctx.db.insert("items", {
            workspaceId,
            areaId,
            title: `Item ${i}`,
            type: "Task",
            status: "Todo",
            dueDate: i < 200 ? "2026-01-01" : "2026-03-01",
            parentId: null,
            archived: false,
            createdAt: now,
            updatedAt: now,
          }),
        );
      }
      return { workspaceId, areaId, ids };
    });
    const owner = t.withIdentity({ subject: "owner" });
    const outsider = t.withIdentity({ subject: "outsider" });
    expect(await outsider.query(api.items.list, { workspaceId })).toEqual([]);
    const active = await owner.query(api.items.list, { workspaceId });
    expect(active).toHaveLength(500);
    expect(active.some((item) => item._id === ids[499])).toBe(true);
    expect(await owner.query(api.items.listByArea, { areaId })).toHaveLength(
      500,
    );
    expect(
      await owner.query(api.items.listAgenda, {
        workspaceId,
        date: "2026-02-02",
        includeOverdue: true,
      }),
    ).toHaveLength(200);
    expect(
      await owner.query(api.items.listAgenda, {
        workspaceId,
        date: "2026-02-02",
      }),
    ).toHaveLength(0);
    expect(
      await owner.query(api.items.listAgenda, {
        workspaceId,
        date: "2026-02-23",
      }),
    ).toHaveLength(300);
    await t.run(async (ctx) => {
      for (const id of ids) {
        await ctx.db.patch("items", id, { dueDate: "2026-03-01" });
      }
    });
    expect(
      await owner.query(api.items.listAgenda, {
        workspaceId,
        date: "2026-03-01",
      }),
    ).toHaveLength(500);
    expect(
      await owner.query(api.items.listAreaRange, {
        areaId,
        fromDate: "2026-03-01",
        toDate: "2026-03-01",
      }),
    ).toHaveLength(500);
    await t.run(async (ctx) => {
      for (const id of ids) await ctx.db.patch("items", id, { archived: true });
    });
    expect(
      await owner.query(api.items.listArchived, { workspaceId }),
    ).toHaveLength(500);

    // Force the scheduled path and include links beyond the first batch.
    vi.useFakeTimers();
    try {
      await t.run(async (ctx) => {
        const createdAt = Date.now();
        await ctx.db.patch("areas", areaId, { archived: true });
        const tagId = await ctx.db.insert("tags", {
          workspaceId,
          name: "Test",
          normalizedName: "test",
          createdAt,
        });
        for (const itemId of [ids[0], ids[10], ids[499]]) {
          await ctx.db.insert("itemTags", {
            workspaceId,
            itemId,
            tagId,
            createdAt,
          });
        }
      });
      await owner.mutation(api.areas.remove, {
        areaId,
        confirmation: "Health",
      });
      expect(
        await t.run((ctx) => ctx.db.query("itemTags").collect()),
      ).toHaveLength(3);
      await t.finishAllScheduledFunctions(vi.runAllTimers, 100);
      expect(
        await t.run((ctx) => ctx.db.query("itemTags").collect()),
      ).toHaveLength(0);
      expect(await t.run((ctx) => ctx.db.query("tags").collect())).toHaveLength(
        1,
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
