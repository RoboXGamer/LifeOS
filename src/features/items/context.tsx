import {
  action,
  createContext,
  createMemo,
  createOptimisticStore,
  createSignal,
  useContext,
  until,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { nanoid } from "nanoid";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { createMutation, createQuery, userError } from "../../convex";
import { useWorkspaces } from "../workspaces/context";

import { createIdentity } from "../optimisticIdentity";

export type ItemType = "Task" | "Note" | "Event" | "Expense" | "Income";
export type ItemStatus = "Todo" | "In Progress" | "Done";
export type ItemPriority = 1 | 2 | 3;
export type FinancialState = "Planned" | "Spent" | "Expected" | "Received";
export type ItemView = Omit<Doc<"items">, "type" | "financialState"> & {
  type?: ItemType;
  financialState?: FinancialState;
  tags: string[];
};

export interface ItemInput {
  boardLaneId?: string;
  title: string;
  areaId: Id<"areas"> | null;
  type: ItemType | null;
  status: ItemStatus | null;
  priority: ItemPriority | null;
  dueDate: string | null;
  amount: number | null;
  financialState: FinancialState | null;
  description: string | null;
  parentId: Id<"items"> | null;
  tags: string[];
}

interface ProfileSummary {
  isAnonymous: boolean;
}

interface ItemModel {
  activeItems: readonly ItemView[];
  ready: Accessor<boolean>;
  archiveReady: Accessor<boolean>;
  key: (item: ItemView) => string;
  archivedItems: readonly ItemView[];
  areas: Accessor<Doc<"areas">[]>;
  tags: Accessor<Doc<"tags">[]>;
  profile: Accessor<ProfileSummary | undefined>;
  error: Accessor<string | null>;
  clearError: () => void;
  inboxItems: Accessor<ItemView[]>;
  agendaItems: (rows: readonly ItemView[]) => ItemView[];
  itemById: (itemId: string | undefined) => ItemView | undefined;
  childrenOf: (itemId: Id<"items">) => ItemView[];
  quickCapture: (
    title: string,
    workspaceId: Id<"workspaces">,
  ) => Promise<boolean>;
  createItem: (input: ItemInput) => Promise<boolean>;
  updateItem: (itemId: Id<"items">, input: ItemInput) => Promise<boolean>;
  setTaskDone: (itemId: Id<"items">, done: boolean) => Promise<boolean>;
  setArchived: (itemId: Id<"items">, archived: boolean) => Promise<boolean>;
}

const ItemContext = createContext<ItemModel>();

function optimisticItem(
  workspaceId: Id<"workspaces">,
  input: ItemInput,
): ItemView {
  const now = Date.now();
  return {
    _id: `temp-${nanoid()}` as Id<"items">,
    boardLaneId: input.boardLaneId,
    _creationTime: now,
    workspaceId,
    title: input.title.trim(),
    areaId: input.areaId,
    type: input.type ?? undefined,
    status: input.type === "Task" ? (input.status ?? "Todo") : undefined,
    priority: input.priority ?? undefined,
    dueDate: input.dueDate || undefined,
    amount:
      input.type === "Expense" || input.type === "Income"
        ? (input.amount ?? undefined)
        : undefined,
    financialState:
      input.type === "Expense" || input.type === "Income"
        ? (input.financialState ??
          (input.type === "Expense" ? "Planned" : "Expected"))
        : undefined,
    description: input.description || undefined,
    parentId: input.parentId,
    archived: false,
    tags: input.tags,
    createdAt: now,
    updatedAt: now,
  };
}

export function ItemProvider(props: ParentProps) {
  const workspaces = useWorkspaces();
  const activeWorkspaceId = () => workspaces.state.activeWorkspaceId;
  const [error, setError] = createSignal<string | null>(null);

  const activeSource = createQuery(
    api.items.list,
    () => {
      const workspaceId = activeWorkspaceId();
      return workspaceId ? { workspaceId } : "skip";
    },
    { initialValue: [] },
  );
  const archivedSource = createQuery(
    api.items.listArchived,
    () => {
      const workspaceId = activeWorkspaceId();
      return workspaceId ? { workspaceId } : "skip";
    },
    { initialValue: [] },
  );
  const areaSource = createQuery(
    api.areas.list,
    () => {
      const workspaceId = activeWorkspaceId();
      return workspaceId ? { workspaceId } : "skip";
    },
    { initialValue: [] },
  );
  const tagSource = createQuery(
    api.tags.list,
    () => {
      const workspaceId = activeWorkspaceId();
      return workspaceId ? { workspaceId } : "skip";
    },
    { initialValue: [] },
  );
  const profileSource = createQuery(api.profiles.current, {}, {});

  const [activeItems, setActiveItems] = createOptimisticStore<ItemView[]>(
    () => activeSource() ?? [],
    [],
    { key: "_id" },
  );
  const [archivedItems, setArchivedItems] = createOptimisticStore<ItemView[]>(
    () => archivedSource() ?? [],
    [],
    { key: "_id" },
  );

  const identity = createIdentity<ItemView>(
    () => activeWorkspaceId() ?? "",
    (item) => item._id,
  );
  const waitForItem = (id: Id<"items">, workspaceId: Id<"workspaces">) =>
    until(
      () =>
        workspaceId !== activeWorkspaceId() ||
        (activeSource() ?? []).some((row) => row._id === id),
      {
        timeout: 10000,
      },
    );

  const quickCaptureMutation = createMutation(api.items.quickCapture);
  const createItemMutation = createMutation(api.items.create);
  const updateItemMutation = createMutation(api.items.update);
  const setTaskDoneMutation = createMutation(api.items.setTaskDone);
  const setArchivedMutation = createMutation(api.items.setArchived);

  const recordFailure = (reason: unknown) => setError(userError(reason, "Could not save this Item. Check your connection and try again."));

  const quickCapture = action(function* (
    title: string,
    workspaceId: Id<"workspaces">,
  ) {
    const cleanTitle = title.trim();
    if (
      !cleanTitle ||
      !workspaces.state.workspaces.some(
        (workspace) =>
          workspace.id === workspaceId &&
          !workspace.shared &&
          workspace.role === "owner",
      )
    )
      return false;
    setError(null);
    let tempId: string | undefined;
    if (workspaceId === activeWorkspaceId()) {
      const optimistic = optimisticItem(workspaceId, {
        title: cleanTitle,
        areaId: null,
        type: null,
        status: null,
        priority: null,
        dueDate: null,
        amount: null,
        financialState: null,
        description: null,
        parentId: null,
        tags: [],
      });
      tempId = optimistic._id;
      identity.begin(tempId, activeItems);
      setActiveItems((draft) => {
        draft.unshift(optimistic);
      });
    }
    try {
      const id = yield quickCaptureMutation({ workspaceId, title: cleanTitle });
      if (tempId) {
        identity.resolve(tempId, id);
        try {
          yield waitForItem(id, workspaceId);
        } catch {}
      }
      return true;
    } catch (reason) {
      if (tempId) identity.reject(tempId);
      recordFailure(reason);
      return false;
    }
  });

  const createPrivateItem = action(function* (input: ItemInput) {
    const workspaceId = activeWorkspaceId();
    if (
      !workspaceId ||
      !input.title.trim() ||
      input.parentId?.startsWith("temp-") ||
      input.areaId?.startsWith("temp-")
    )
      return false;
    setError(null);
    let optimistic = optimisticItem(workspaceId, input);
    if (input.parentId) {
      const parent = activeItems.find((item) => item._id === input.parentId);
      if (parent) optimistic = { ...optimistic, areaId: parent.areaId };
    }
    identity.begin(optimistic._id, activeItems);
    setActiveItems((draft) => {
      // The active subscription returns creation order. Inbox sorts separately.
      draft.push(optimistic);
    });
    try {
      const id = yield createItemMutation({ workspaceId, ...input });
      identity.resolve(optimistic._id, id);
      try {
        yield waitForItem(id, workspaceId);
      } catch {}
      return true;
    } catch (reason) {
      identity.reject(optimistic._id);
      recordFailure(reason);
      return false;
    }
  });

  const createItem = async (input: ItemInput) => {
    const workspace = workspaces.activeWorkspace();
    if (!workspace || !input.title.trim()) return false;
    if (!workspace.shared) return createPrivateItem(input);
    // Shared Items need their server ID before they can be assigned or discussed.
    setError(null);
    try {
      await createItemMutation({ workspaceId: workspace.id, ...input });
      return true;
    } catch (reason) {
      recordFailure(reason);
      return false;
    }
  };

  const updateItem = action(function* (itemId: Id<"items">, input: ItemInput) {
    if (
      itemId.startsWith("temp-") ||
      input.parentId?.startsWith("temp-") ||
      input.areaId?.startsWith("temp-")
    )
      return false;
    setError(null);
    const expectedUpdatedAt = activeItems.find(
      (entry) => entry._id === itemId,
    )?.updatedAt;
    if (expectedUpdatedAt === undefined) return false;
    setActiveItems((draft) => {
      const item = draft.find((entry) => entry._id === itemId);
      if (!item) return;
      const oldAreaId = item.areaId;
      let areaId = input.areaId;
      let parentId = input.parentId;
      if (parentId) {
        const parent = draft.find((entry) => entry._id === parentId);
        if (parent) areaId = parent.areaId;
      } else if (item.parentId && areaId !== oldAreaId) {
        parentId = null;
      }
      Object.assign(item, {
        ...input,
        areaId,
        parentId,
        type: input.type ?? undefined,
        status: input.type === "Task" ? (input.status ?? "Todo") : undefined,
        priority: input.priority ?? undefined,
        dueDate: input.dueDate || undefined,
        amount:
          input.type === "Expense" || input.type === "Income"
            ? (input.amount ?? undefined)
            : undefined,
        financialState:
          input.type === "Expense" || input.type === "Income"
            ? (input.financialState ??
              (input.type === "Expense" ? "Planned" : "Expected"))
            : undefined,
        description: input.description || undefined,
        updatedAt: Date.now(),
      });
      if (!item.parentId && areaId !== oldAreaId) {
        for (const child of draft) {
          if (child.parentId === itemId) child.areaId = areaId;
        }
      }
    });
    try {
      yield updateItemMutation({ itemId, expectedUpdatedAt, ...input });
      return true;
    } catch (reason) {
      recordFailure(reason);
      return false;
    }
  });

  const setTaskDone = action(function* (itemId: Id<"items">, done: boolean) {
    if (itemId.startsWith("temp-")) return false;
    setError(null);
    if (!workspaces.activeWorkspace()?.shared)
      setActiveItems((draft) => {
        const item = draft.find((entry) => entry._id === itemId);
        if (item) {
          item.status = done ? "Done" : "Todo";
          item.updatedAt = Date.now();
        }
      });
    try {
      yield setTaskDoneMutation({ itemId, done });
      return true;
    } catch (reason) {
      recordFailure(reason);
      return false;
    }
  });

  const setArchived = action(function* (
    itemId: Id<"items">,
    archived: boolean,
  ) {
    setError(null);
    if (itemId.startsWith("temp-")) return false;
    const source = archived ? activeItems : archivedItems;
    const targetIds = new Set<Id<"items">>();
    const selected = source.find((item) => item._id === itemId);
    if (
      selected?.parentId &&
      (archived || !source.some((row) => row._id === selected.parentId))
    ) {
      targetIds.add(selected._id);
    } else {
      const rootId = selected?.parentId ?? selected?._id;
      if (rootId) {
        targetIds.add(rootId);
        for (const item of source) {
          if (item.parentId === rootId) targetIds.add(item._id);
        }
      }
    }
    const moved = source
      .filter((item) => targetIds.has(item._id))
      .map((item) => ({
        ...item,
        archived,
        updatedAt: Date.now(),
      }));
    if (archived) {
      setActiveItems((draft) =>
        draft.filter((item) => !targetIds.has(item._id)),
      );
      setArchivedItems((draft) => {
        draft.unshift(...moved);
      });
    } else {
      setArchivedItems((draft) =>
        draft.filter((item) => !targetIds.has(item._id)),
      );
      setActiveItems((draft) => {
        draft.unshift(...moved);
      });
    }
    try {
      yield setArchivedMutation({ itemId, archived });
      return true;
    } catch (reason) {
      recordFailure(reason);
      return false;
    }
  });

  const visibleItems = createMemo(() =>
    identity.rows(
      activeItems.filter((item) => item.workspaceId === activeWorkspaceId()),
    ),
  );
  const visibleArchive = createMemo(() =>
    archivedItems.filter((item) => item.workspaceId === activeWorkspaceId()),
  );
  const byId = createMemo(
    () =>
      new Map<string, ItemView>(
        [...visibleArchive(), ...visibleItems()].map((row) => [row._id, row]),
      ),
  );
  const byParent = createMemo(() => {
    const buckets = new Map<ItemView["parentId"], ItemView[]>();
    for (const item of visibleItems()) {
      const list = buckets.get(item.parentId);
      if (list) list.push(item);
      else buckets.set(item.parentId, [item]);
    }
    return buckets;
  });
  const model: ItemModel = {
    get activeItems() {
      return visibleItems();
    },
    ready: () =>
      activeSource.ready() && areaSource.ready() && tagSource.ready(),
    archiveReady: archivedSource.ready,
    key: identity.key,
    get archivedItems() {
      return visibleArchive();
    },
    areas: () => areaSource() ?? [],
    tags: () => tagSource() ?? [],
    profile: () => profileSource() ?? undefined,
    error,
    clearError: () => setError(null),
    agendaItems: (rows) =>
      identity.rows(
        [...rows, ...activeItems].filter(
          (row) => row.workspaceId === activeWorkspaceId(),
        ),
      ),
    inboxItems: () =>
      (byParent().get(null) ?? []).filter((item) => !item.areaId),
    itemById: (id) => (id ? byId().get(id) : undefined),
    childrenOf: (id) => byParent().get(id) ?? [],
    quickCapture,
    createItem,
    updateItem,
    setTaskDone,
    setArchived,
  };

  return <ItemContext value={model}>{props.children}</ItemContext>;
}

export function useItems(): ItemModel {
  return useContext(ItemContext);
}
