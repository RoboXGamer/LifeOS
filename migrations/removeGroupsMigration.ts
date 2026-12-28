import { v } from "convex/values";
import { internalMutation } from "../convex/_generated/server";

// Run with the legacy schema deployed before deploying the schema that removes
// these fields. One bounded page per call; the caller continues with the cursor.
export const cleanPage = internalMutation({
  args: {
    table: v.union(v.literal("areas"), v.literal("items")),
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, { table, cursor }) => {
    const page = await ctx.db.query(table).paginate({ cursor, numItems: 100 });
    let changed = 0;
    for (const row of page.page) {
      const legacy = row as typeof row & {
        groups?: unknown;
        moduleKey?: unknown;
        cycleKey?: unknown;
      };
      if (table === "areas" && legacy.groups !== undefined) {
        await ctx.db.patch(
          "areas",
          row._id as never,
          { groups: undefined } as never,
        );
        changed++;
      } else if (
        table === "items" &&
        (legacy.moduleKey !== undefined || legacy.cycleKey !== undefined)
      ) {
        await ctx.db.patch(
          "items",
          row._id as never,
          { moduleKey: undefined, cycleKey: undefined } as never,
        );
        changed++;
      }
    }
    return {
      changed,
      scanned: page.page.length,
      isDone: page.isDone,
      cursor: page.isDone ? null : page.continueCursor,
    };
  },
});
