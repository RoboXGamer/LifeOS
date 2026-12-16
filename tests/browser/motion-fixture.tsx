import { Errored, For, Show, createSignal } from "solid-js";
import { render } from "@solidjs/web";
import type { ConvexClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { ConvexProvider } from "../../src/convex/context";
import { createQuery } from "../../src/convex/query";
import { LoadingRegion } from "../../src/components/ui/LoadingRegion";
import { createPresence } from "../../src/components/ui/motion/presence";
import { createMotionRef } from "../../src/components/ui/motion/ref";
import { createIdentity } from "../../src/features/optimisticIdentity";
import { Modal } from "../../src/components/ui/Dialog";
import { RetainedShow } from "../../src/components/ui/RetainedShow";
import { motionDiagnostics } from "../../src/components/ui/motion/engine";
import { listMotionDiagnostics } from "../../src/components/ui/motion/list";
import { setMotionMode } from "../../src/components/ui/motion/policy";

type Row = { id: string; title: string };
type Subscription = {
  scope: string;
  next: (rows: Row[]) => void;
  fail: (error: Error) => void;
  live: boolean;
};

/** Browser regression fixture. No product route and no server writes. */
export function mountMotionFixture(host: HTMLElement) {
  const subscriptions: Subscription[] = [];
  const cached = new Map<string, Row[]>();
  const client = {
    onUpdate(
      _query: unknown,
      args: { scope: string },
      next: Subscription["next"],
      fail: Subscription["fail"],
    ) {
      const sub = { scope: args.scope, next, fail, live: true };
      subscriptions.push(sub);
      return {
        getCurrentValue: () => cached.get(args.scope),
        unsubscribe: () => {
          sub.live = false;
        },
      };
    },
  } as unknown as ConvexClient;
  const [scope, setScope] = createSignal<string | undefined>("A");
  const [rows, setRows] = createSignal<Row[]>([]);
  const [panel, setPanel] = createSignal(false);
  const [dialog, setDialog] = createSignal(false);
  const [payload, setPayload] = createSignal<{ id: string } | undefined>(
    undefined,
  );
  let identity!: ReturnType<typeof createIdentity<Row>>;
  function Content() {
    const query = createQuery(
      makeFunctionReference<"query", { scope: string }, Row[]>("test:rows"),
      () => (scope() ? { scope: scope()! } : "skip"),
      { initialValue: [] },
    );
    identity = createIdentity<Row>(
      () => "fixture",
      (row) => row.id,
    );
    const presence = createPresence(panel);
    const motionRef = createMotionRef();
    return (
      <>
        <Errored fallback={(error) => <p data-error>{String(error())}</p>}>
          <LoadingRegion
            ready={query.ready()}
            fallback={<p data-loading>Loading</p>}
          >
            <p data-result>{JSON.stringify(query())}</p>
          </LoadingRegion>
        </Errored>
        <div
          ref={motionRef}
          data-motion-surface
          style={{ height: "500px", overflow: "auto" }}
        >
          <div data-motion-list style={{ display: "grid", gap: "8px" }}>
            <For each={identity.rows(rows())} keyed={identity.key}>
              {(row) => (
                <div
                  data-motion-key={identity.key(row())}
                  data-id={row().id}
                  style={{
                    height: "44px",
                    background: "white",
                    border: "1px solid #ddd",
                  }}
                >
                  <input aria-label={row().title} value={row().title} />
                </div>
              )}
            </For>
          </div>
        </div>
        <Show when={presence.present()}>
          <aside
            ref={presence.ref}
            data-presence
            inert={!panel()}
            style={{ background: "white", height: "64px" }}
          >
            Panel
          </aside>
        </Show>
        <RetainedShow when={dialog()}>
          <Modal open={true} title="Fixture dialog" onOpenChange={setDialog}>
            <button onClick={() => setDialog(false)}>Close fixture</button>
          </Modal>
        </RetainedShow>
        <RetainedShow when={payload()} keyed>
          {(value) => <span data-keyed-payload>{value.id}</span>}
        </RetainedShow>
      </>
    );
  }
  const dispose = render(
    () => (
      <ConvexProvider client={client}>
        <Content />
      </ConvexProvider>
    ),
    host,
  );
  return {
    diagnostics: () => ({
      engine: motionDiagnostics(),
      lists: listMotionDiagnostics(),
    }),
    emit(scope: string, value: Row[]) {
      cached.set(scope, value);
      subscriptions
        .filter((s) => s.live && s.scope === scope)
        .forEach((s) => s.next(value));
    },
    error(scope: string) {
      subscriptions
        .filter((s) => s.live && s.scope === scope)
        .forEach((s) => s.fail(new Error("Fixture query failed")));
    },
    scope: setScope,
    rows: setRows,
    begin(temp: string) {
      identity.begin(temp, rows());
    },
    resolve: (temp: string, real: string) => identity.resolve(temp, real),
    reject: (temp: string) => identity.reject(temp),
    panel: setPanel,
    dialog: setDialog,
    payload: (id: string | undefined) => setPayload(id ? { id } : undefined),
    setMotionMode,
    live: () => subscriptions.filter((s) => s.live).map((s) => s.scope),
    dispose,
  };
}
