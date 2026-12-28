import { describe, expect, it } from "vitest";
import {
  boardTasks,
  boardOtherItems,
  matchesItem,
  itemInput,
} from "../src/features/items/board";
import type { ItemView } from "../src/features/items/context";

const day = 86400000;
const now = day * 100;
const base = {
  _id: "demo42",
  title: "Write summary",
  type: "Task",
  status: "Todo",
  tags: ["Weekly"],
  priority: 1,
  description: "Review notes",
  parentId: "family",
  areaId: "work",
  dueDate: "2026-12-20",
  updatedAt: now,
} as unknown as ItemView;
const done: ItemView = { ...base, status: "Done", completedAt: now - 8 * day };
const rows = [base, done, { ...base, type: "Note" as const }];

describe("Personal task board", () => {
  it("matches words across fields, independent of case and order", () => {
    expect(matchesItem(base, "notes   WRITE #weekly demo42 work", "Work")).toBe(
      true,
    );
    expect(matchesItem(base, "summary absent")).toBe(false);
  });
  it("combines priority and tag filters without including notes", () => {
    expect(boardTasks(rows, "", "1", "Weekly", "", now)).toEqual([base, done]);
    expect(boardTasks(rows, "", "0", "Weekly", "", now)).toEqual([]);
    expect(boardTasks(rows, "", "1", "Other", "", now)).toEqual([]);
  });
  it("keeps non-task Items visible and applies the same text, priority and tag filters", () => {
    const note = { ...base, type: "Note" as const };
    const expense = { ...base, type: "Expense" as const, title: "Supplies" };
    expect(boardOtherItems([base, note, expense], "", "", "")).toEqual([
      note,
      expense,
    ]);
    expect(
      boardOtherItems([base, note, expense], "notes", "1", "Weekly"),
    ).toEqual([note, expense]);
    expect(
      boardOtherItems([base, note, expense], "supplies", "1", "Weekly"),
    ).toEqual([expense]);
    expect(boardOtherItems([base, note, expense], "", "2", "Weekly")).toEqual(
      [],
    );
  });
  it("uses completion time instead of last edit for done windows", () => {
    expect(boardTasks(rows, "", "", "", "7", now)).toEqual([base]);
    expect(boardTasks(rows, "", "", "", "30", now)).toEqual([base, done]);
    expect(boardTasks(rows, "", "", "", "hidden", now)).toEqual([base]);
  });
  it("retains family and metadata on status changes", () => {
    expect({ ...itemInput(base), status: "Done" }).toMatchObject({
      parentId: "family",
      areaId: "work",
      priority: 1,
      tags: ["Weekly"],
      description: "Review notes",
      dueDate: "2026-12-20",
      status: "Done",
    });
  });
});
