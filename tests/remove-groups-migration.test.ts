import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { internal } from "../convex/_generated/api";

const modules = {
  ...import.meta.glob("../convex/**/*.ts"),
  "../convex/removeGroupsMigration.ts": () =>
    import("../migrations/removeGroupsMigration"),
};

test("removes only legacy group fields across pages and is safe to rerun", async () => {
  // No schema: these are legacy records that the new strict schema rejects.
  const t = convexTest(undefined, modules);
  const { areaId, itemId } = await t.run(async (ctx) => {
    const workspaceId = await ctx.db.insert("workspaces", { name: "Life" });
    const areaId = await ctx.db.insert("areas", {
      workspaceId,
      name: "Health",
      groups: [{ kind: "Cycle", name: "Week", key: "week" }],
      board: { lanes: [], order: [], revision: 3 },
    });
    let itemId = "";
    for (let i = 0; i < 105; i++) {
      itemId = await ctx.db.insert("items", {
        workspaceId,
        areaId,
        title: `Item ${i}`,
        moduleKey: "module",
        cycleKey: "week",
        dueDate: "2026-12-27",
      });
    }
    return { areaId, itemId };
  });
  for (const table of ["areas", "items"] as const) {
    let cursor: string | null = null;
    let total = 0;
    do {
      const page = await t.mutation(internal.removeGroupsMigration.cleanPage, {
        table,
        cursor,
      });
      total += page.changed;
      cursor = page.cursor;
    } while (cursor);
    expect(total).toBe(table === "areas" ? 1 : 105);
    const again = await t.mutation(internal.removeGroupsMigration.cleanPage, {
      table,
      cursor: null,
    });
    expect(again.changed).toBe(0);
  }
  const result = await t.run(async (ctx) => ({
    area: await ctx.db.get(areaId),
    item: await ctx.db.get(itemId),
  }));
  expect(result.area).toMatchObject({ name: "Health", board: { revision: 3 } });
  expect(result.area).not.toHaveProperty("groups");
  expect(result.item).toMatchObject({
    title: "Item 104",
    dueDate: "2026-12-27",
    areaId,
  });
  expect(result.item).not.toHaveProperty("moduleKey");
  expect(result.item).not.toHaveProperty("cycleKey");
});
