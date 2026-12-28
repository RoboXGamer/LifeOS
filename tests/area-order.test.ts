import { expect, it } from "vitest";
import { ordered, reorder } from "../src/features/areaOrder";

it("reorders visible Areas in either direction without dropping other Workspaces", () => {
  const initial = ["work", "other-workspace", "health", "archived", "study"];
  const forward = reorder(
    initial,
    ["work", "health", "study"],
    "work",
    "study",
  );
  expect(forward).toEqual([
    "health",
    "study",
    "work",
    "other-workspace",
    "archived",
  ]);
  const back = reorder(forward, forward.slice(0, 3), "work", "health");
  const rows = ["new", "study", "health", "work", "next"].map((_id) => ({
    _id,
  }));
  expect(ordered(rows, back).map((row) => row._id)).toEqual([
    "work",
    "health",
    "study",
    "new",
    "next",
  ]);
  expect(rows[0]._id).toBe("new");
});

it("ignores drops on the same Area or an Area no longer visible", () => {
  const initial = ["work", "health"];
  expect(reorder(initial, initial, "work", "work")).toBe(initial);
  expect(reorder(initial, ["work"], "work", "health")).toBe(initial);
  expect(reorder(initial, ["health"], "work", "health")).toBe(initial);
});
