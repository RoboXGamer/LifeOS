import type { ItemInput, ItemView } from "./context";

export function matchesWords(text: string, query: string) {
  const normalized = text.toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => normalized.includes(word));
}

export function matchesItem(item: ItemView, query: string, area = "") {
  return matchesWords(
    [
      item.title,
      item.description,
      item._id,
      item.type,
      item.status,
      ...item.tags.map((tag) => "#" + tag),
      area,
    ].join(" "),
    query,
  );
}

export function itemInput(item: ItemView): ItemInput {
  return {
    title: item.title,
    areaId: item.areaId,
    type: item.type ?? null,
    status: item.status ?? null,
    priority: item.priority ?? null,
    dueDate: item.dueDate ?? null,
    amount: item.amount ?? null,
    financialState: item.financialState ?? null,
    description: item.description ?? null,
    parentId: item.parentId,
    tags: item.tags,
  };
}

export function boardTasks(
  rows: readonly ItemView[],
  query: string,
  priority: string,
  tag: string,
  windowDays: string,
  now: number,
) {
  return rows.filter(
    (item) =>
      item.type === "Task" &&
      matchesItem(item, query) &&
      (!priority || String(item.priority ?? 0) === priority) &&
      (!tag || item.tags.includes(tag)) &&
      (item.status !== "Done" ||
        !windowDays ||
        (windowDays !== "hidden" &&
          (item.completedAt ?? item.updatedAt) >=
            now - Number(windowDays) * 86400000)),
  );
}

export function boardOtherItems(
  rows: readonly ItemView[],
  query: string,
  priority: string,
  tag: string,
) {
  return rows.filter(
    (item) =>
      item.type !== "Task" &&
      matchesItem(item, query) &&
      (!priority || String(item.priority ?? 0) === priority) &&
      (!tag || item.tags.includes(tag)),
  );
}
