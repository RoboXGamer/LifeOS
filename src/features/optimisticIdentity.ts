import { createEffect, createSignal, onSettled, type Accessor } from "solid-js";
import { motionLimits } from "../components/ui/motion/policy";

/** Correlates IDs, never names. Server IDs remain the only mutation arguments. */
export class IdentityRegistry {
  private aliases = new Map<string, string>();
  private known = new Set<string>();
  private pending = new Map<string, ReturnType<typeof setTimeout>>();
  private notify: () => void;
  private timeout: number;
  constructor(
    notify: () => void = () => {},
    timeout: number = motionLimits.identityTimeout,
  ) {
    this.notify = notify;
    this.timeout = timeout;
  }
  key(id: string) {
    return this.aliases.get(id) ?? id;
  }
  begin(tempId: string, existing: readonly string[]) {
    existing.forEach((id) => this.known.add(id));
    this.aliases.set(tempId, tempId);
    this.pending.set(
      tempId,
      setTimeout(() => {
        this.pending.delete(tempId);
        this.notify();
      }, this.timeout),
    );
    this.notify();
  }
  resolve(tempId: string, serverId: string) {
    const timer = this.pending.get(tempId);
    if (timer) clearTimeout(timer);
    this.pending.delete(tempId);
    const key = this.known.has(serverId)
      ? this.key(serverId)
      : this.key(tempId);
    this.aliases.set(serverId, key);
    this.aliases.set(tempId, key);
    this.known.add(serverId);
    this.notify();
  }
  reject(tempId: string) {
    clearTimeout(this.pending.get(tempId));
    this.pending.delete(tempId);
    this.aliases.delete(tempId);
    this.known.delete(tempId);
    this.notify();
  }
  project<T>(rows: readonly T[], idOf: (row: T) => string): T[] {
    const canonical = new Map<string, T>();
    for (const row of rows) {
      const id = idOf(row);
      if (!id.startsWith("temp-") && !this.known.has(id) && this.pending.size)
        continue;
      this.known.add(id);
      const key = this.key(id);
      if (!canonical.has(key) || !id.startsWith("temp-"))
        canonical.set(key, row);
    }
    return [...canonical.values()];
  }
  dispose() {
    this.pending.forEach((timer) => clearTimeout(timer));
    this.pending.clear();
    this.known.clear();
    this.aliases.clear();
  }
}

export function createIdentity<T>(
  scope: Accessor<string>,
  idOf: (row: T) => string,
) {
  const [version, setVersion] = createSignal(0);
  const registry = new IdentityRegistry(() => setVersion((v) => v + 1));
  const operations = new Set<string>();
  createEffect(scope, () => {
    registry.dispose();
    operations.clear();
    setVersion((v) => v + 1);
  });
  onSettled(() => () => registry.dispose());
  return {
    begin: (id: string, existing: readonly T[]) => {
      operations.add(id);
      registry.begin(id, existing.map(idOf));
    },
    resolve: (temp: string, real: string) => {
      if (!operations.delete(temp)) return;
      registry.resolve(temp, real);
    },
    reject: (id: string) => {
      if (!operations.delete(id)) return;
      registry.reject(id);
    },
    key: (row: T) => {
      version();
      return scope() + "/" + registry.key(idOf(row));
    },
    rows: (rows: readonly T[]) => {
      version();
      return registry.project(rows, idOf);
    },
  };
}
