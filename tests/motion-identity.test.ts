import { afterEach, describe, expect, it, vi } from "vitest";
import { IdentityRegistry } from "../src/features/optimisticIdentity";
type Row = { id: string; title?: string };
const ids = (registry: IdentityRegistry, rows: Row[]) =>
  registry.project(rows, (row) => row.id).map((row) => row.id);
afterEach(() => vi.useRealTimers());
describe("optimistic presentation identity", () => {
  it("keeps the same key when acknowledgement arrives before subscription", () => {
    const registry = new IdentityRegistry();
    registry.begin("temp-a", []);
    const key = registry.key("temp-a");
    registry.resolve("temp-a", "a");
    expect(ids(registry, [{ id: "temp-a" }, { id: "a" }])).toEqual(["a"]);
    expect(registry.key("a")).toBe(key);
    registry.dispose();
  });
  it("stages unknown subscription rows until acknowledgement, then releases remote additions", () => {
    const registry = new IdentityRegistry();
    ids(registry, [{ id: "old" }]);
    registry.begin(
      "temp-a",
      [{ id: "old" }].map((r) => r.id),
    );
    expect(
      ids(registry, [
        { id: "old" },
        { id: "a" },
        { id: "remote" },
        { id: "temp-a" },
      ]),
    ).toEqual(["old", "temp-a"]);
    registry.resolve("temp-a", "a");
    expect(
      ids(registry, [
        { id: "old" },
        { id: "a" },
        { id: "remote" },
        { id: "temp-a" },
      ]),
    ).toEqual(["old", "a", "remote"]);
    expect(registry.key("a")).toBe("temp-a");
    registry.dispose();
  });
  it("correlates concurrent identical captures by returned IDs", () => {
    const registry = new IdentityRegistry();
    registry.begin("temp-a", []);
    registry.begin("temp-b", []);
    registry.resolve("temp-b", "b");
    registry.resolve("temp-a", "a");
    const rows = [
      { id: "temp-a", title: "same" },
      { id: "temp-b", title: "same" },
      { id: "a", title: "same" },
      { id: "b", title: "same" },
    ];
    expect(ids(registry, rows)).toEqual(["a", "b"]);
    expect(registry.key("a")).toBe("temp-a");
    expect(registry.key("b")).toBe("temp-b");
    registry.dispose();
  });
  it("deduplicates an existing tag without replacing its existing key", () => {
    const registry = new IdentityRegistry();
    ids(registry, [{ id: "existing" }]);
    registry.begin("temp-tag", ["existing"]);
    registry.resolve("temp-tag", "existing");
    expect(registry.key("existing")).toBe("existing");
    expect(ids(registry, [{ id: "temp-tag" }, { id: "existing" }])).toEqual([
      "existing",
    ]);
    registry.dispose();
  });
  it("bounds staging and releases remote rows on a stalled acknowledgement", () => {
    vi.useFakeTimers();
    const notify = vi.fn(),
      registry = new IdentityRegistry(notify, 250);
    registry.begin("temp-a", []);
    expect(ids(registry, [{ id: "remote" }])).toEqual([]);
    vi.advanceTimersByTime(250);
    expect(ids(registry, [{ id: "remote" }])).toEqual(["remote"]);
    registry.resolve("temp-a", "remote");
    expect(registry.key("remote")).toBe("remote");
    registry.dispose();
  });
  it("releases staged data on rollback and clears timers on disposal", () => {
    vi.useFakeTimers();
    const registry = new IdentityRegistry();
    registry.begin("temp-a", []);
    registry.reject("temp-a");
    expect(ids(registry, [{ id: "remote" }])).toEqual(["remote"]);
    registry.begin("temp-b", ["remote"]);
    registry.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(registry.key("temp-b")).toBe("temp-b");
  });
});
