import { Button } from "./Button";
import { createSignal, For, type Accessor } from "solid-js";

type Failed<T> = { id: string; value: T };

/** Keep failed submissions separate from the current editor and workspace. */
export function createFailedCaptures<T>(scope: Accessor<string>, kind: string) {
  const [version, changed] = createSignal(0);
  const memory = new Map<string, Failed<T>[]>();
  const key = (workspace: string) => `lifeos.failed.${kind}.${workspace}`;
  const read = (workspace: string): Failed<T>[] => {
    if (!workspace) return [];
    if (memory.has(workspace)) return memory.get(workspace)!;
    try { return JSON.parse(sessionStorage.getItem(key(workspace)) || "[]"); }
    catch { return []; }
  };
  const write = (workspace: string, rows: Failed<T>[]) => {
    memory.set(workspace, rows);
    try { sessionStorage.setItem(key(workspace), JSON.stringify(rows)); } catch { /* session storage may be unavailable */ }
    changed((n) => n + 1);
  };
  const rows = () => { version(); return read(scope()); };
  const add = (workspace: string, value: T) => write(workspace, [...read(workspace), { id: crypto.randomUUID(), value }]);
  const remove = (workspace: string, id: string) => write(workspace, read(workspace).filter((row) => row.id !== id));
  return { rows, add, remove };
}

export function FailedCaptures<T>(props: {
  queue: ReturnType<typeof createFailedCaptures<T>>;
  scope: Accessor<string>;
  label: (value: T) => string;
  retry: (value: T) => Promise<boolean>;
}) {
  const [pending, setPending] = createSignal<string[]>([]);
  return <div aria-live="polite"><For each={props.queue.rows()} keyed={(row) => row.id}>{(row) => <div class="failed-capture">
    <span>Not saved: {props.label(row().value)}</span>{" "}
    <Button size="compact" pending={pending().includes(row().id)} onClick={async () => {
      const entry = row(); const workspace = props.scope();
      if (pending().includes(entry.id)) return;
      setPending((ids) => [...ids, entry.id]);
      try { if (await props.retry(entry.value)) props.queue.remove(workspace, entry.id); }
      finally { setPending((ids) => ids.filter((id) => id !== entry.id)); }
    }}>Retry</Button>{" "}
    <Button variant="quiet" size="compact" disabled={pending().includes(row().id)} onClick={() => props.queue.remove(props.scope(), row().id)}>Discard</Button>
  </div>}</For></div>;
}
