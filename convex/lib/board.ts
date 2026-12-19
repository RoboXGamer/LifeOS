import type { Doc } from "../_generated/dataModel";

export type Lane = NonNullable<Doc<"areas">["board"]>["lanes"][number];
export const defaults: Lane[] = [
  { id: "Todo", name: "To do", status: "Todo" },
  { id: "In Progress", name: "In Progress", status: "In Progress" },
  { id: "Done", name: "Done", status: "Done" },
];
export function laneOf(
  item: Pick<Doc<"items">, "boardLaneId" | "status">,
  lanes: Lane[],
) {
  return (
    lanes.find((l) => l.id === item.boardLaneId && l.status === item.status)
      ?.id ??
    item.status ??
    "Todo"
  );
}
