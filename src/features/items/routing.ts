import { useLocation, useNavigate } from "@solidjs/router";
import { createContext, useContext, type Signal } from "solid-js";
import type { AppRouteSearch, ItemPanelMode } from "../../router";

// A collapsed editor is still the current route. Re-selecting the same item
// must reveal it even when the router correctly skips a duplicate navigation.
export const InspectorCollapsed = createContext<Signal<boolean>>();

function toQueryString(search: AppRouteSearch): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === "string" && value.length > 0) params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function useItemPanelRoute() {
  const [collapsed, setCollapsed] = useContext(InspectorCollapsed);
  const location = useLocation();
  const navigate = useNavigate();
  const search = () => location.query as AppRouteSearch;

  const update = (next: AppRouteSearch, replace = false) => {
    if (next.item || next.mode === "create") setCollapsed(false);
    const merged = {
      ...next,
      q: search().q,
      view: search().view,
      day: search().day,
      period: search().period,
      tag: search().tag,
      task: search().task,
      discussion: search().discussion,
      section: search().section,
    };
    navigate(`${location.pathname}${toQueryString(merged)}`, {
      replace,
      scroll: false,
    });
  };

  const openItem = (itemId: string, mode: ItemPanelMode = "view") =>
    update({ item: itemId, mode });
  const createItem = (options?: {
    area?: string;
    parent?: string;
    date?: string;
    type?: "Event";
  }) =>
    update({
      mode: "create",
      area: options?.area,
      parent: options?.parent,
      date: options?.date,
      type: options?.type,
    });
  const close = () => update({});

  return { search, update, openItem, createItem, close, collapsed, setCollapsed };
}
