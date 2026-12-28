const storageKey = "lifeos.ui.order";

export function readAreaOrder(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (Array.isArray(ids) && ids.every((id) => typeof id === "string"))
      return ids;
  } catch {
    // Storage may be unavailable or contain an older value.
  }
  return [];
}

export function ordered<T extends { _id: string }>(
  rows: readonly T[],
  ids: readonly string[],
) {
  const ranks = new Map(ids.map((id, index) => [id, index]));
  return [...rows].sort(
    (a, b) =>
      (ranks.get(a._id) ?? ids.length) - (ranks.get(b._id) ?? ids.length),
  );
}

export function reorder(
  previous: string[],
  visible: string[],
  from: string,
  to: string,
) {
  const start = visible.indexOf(from);
  const end = visible.indexOf(to);
  if (start < 0 || end < 0 || start === end) return previous;
  const next = [...visible];
  next.splice(start, 1);
  next.splice(end, 0, from);
  // Keep IDs for other Workspaces and archived Areas.
  const active = new Set(visible);
  return [...next, ...previous.filter((id) => !active.has(id))];
}

export function saveAreaOrder(ids: string[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(ids));
  } catch {
    // The order still applies while the page is open.
  }
}
