import {
  createMemo,
  createSignal,
  onCleanup,
  useContext,
  type Accessor,
} from "solid-js";
import { isServer } from "@solidjs/web";
import type {
  FunctionArgs,
  FunctionReference,
  FunctionReturnType,
} from "convex/server";
import { ConvexClientContext } from "./context";
import {
  resolveValue,
  toError,
  type CreateQueryOptions,
  type MaybeAccessor,
} from "./utils";

function hasOwnInitialValue<T>(
  options: CreateQueryOptions<T> | undefined,
): options is CreateQueryOptions<T> & { initialValue: T } {
  return (
    options != null &&
    Object.prototype.hasOwnProperty.call(options, "initialValue")
  );
}

function syncThenable<T>(value: T): PromiseLike<T> {
  return {
    then(onfulfilled?: ((current: T) => unknown) | null) {
      return syncThenable(onfulfilled ? onfulfilled(value) : value);
    },
  } as PromiseLike<T>;
}

export type QueryStatus = "pending" | "ready" | "disabled" | "error";
export type QueryAccessor<T> = Accessor<T> & {
  ready: Accessor<boolean>;
  status: Accessor<QueryStatus>;
};

export function createQuery<Query extends FunctionReference<"query">>(
  query: Query,
  args: MaybeAccessor<FunctionArgs<Query> | "skip">,
  options?: CreateQueryOptions<FunctionReturnType<Query> | undefined>,
): QueryAccessor<FunctionReturnType<Query> | undefined> {
  const client = useContext(ConvexClientContext);

  if (!client && !isServer) {
    throw new Error("createQuery must be used within ConvexProvider");
  }

  const hasInitialValue = hasOwnInitialValue(options);
  const initialValue = hasInitialValue ? options.initialValue : undefined;

  let activeDispose: (() => void) | undefined;
  // Subscription lifecycle metadata is internal to this async computation.
  const [status, setStatus] = createSignal<QueryStatus>("pending", {
    ownedWrite: true,
  });

  const value = createMemo<FunctionReturnType<Query> | undefined>(
    () => {
      if (!client)
        throw new Error("createQuery must be used within ConvexProvider");

      activeDispose?.();

      const queryArgs = resolveValue(args);
      setStatus(queryArgs === "skip" ? "disabled" : "pending");

      if (queryArgs === "skip") {
        activeDispose = undefined;
        let yielded = false;
        return {
          [Symbol.asyncIterator]() {
            return {
              next() {
                if (yielded) {
                  return syncThenable({
                    value: undefined as FunctionReturnType<Query>,
                    done: true,
                  });
                }
                yielded = true;
                return syncThenable({
                  value: undefined as FunctionReturnType<Query>,
                  done: false,
                });
              },
            };
          },
        } as unknown as FunctionReturnType<Query> | undefined;
      }

      const queue: FunctionReturnType<Query>[] = [];
      let nextResolve:
        ((result: IteratorResult<FunctionReturnType<Query>>) => void) | null =
        null;
      let nextReject: ((reason?: unknown) => void) | null = null;
      let pendingError: Error | null = null;
      let closed = false;

      const unsubscribe = client.onUpdate(
        query,
        queryArgs,
        (result) => {
          if (closed) return;
          setStatus("ready");
          if (nextResolve) {
            const resolve = nextResolve;
            nextResolve = null;
            nextReject = null;
            resolve({ value: result, done: false });
            return;
          }
          queue.push(result);
        },
        (reason) => {
          const error = toError(reason);
          if (closed) return;
          setStatus("error");
          if (nextReject) {
            const reject = nextReject;
            nextResolve = null;
            nextReject = null;
            reject(error);
            return;
          }
          pendingError = error;
        },
      );

      const disposeQuery = () => {
        if (closed) return;
        closed = true;
        unsubscribe.unsubscribe();
        if (nextResolve) {
          nextResolve({
            value: undefined as FunctionReturnType<Query>,
            done: true,
          });
          nextResolve = null;
          nextReject = null;
        }
        if (activeDispose === disposeQuery) {
          activeDispose = undefined;
        }
      };
      activeDispose = disposeQuery;

      const currentValue = unsubscribe.getCurrentValue();
      if (currentValue !== undefined) {
        queue.push(currentValue);
        setStatus("ready");
      } else if (
        hasInitialValue &&
        initialValue !== undefined &&
        queue.length === 0
      ) {
        queue.push(initialValue as FunctionReturnType<Query>);
      }

      onCleanup(disposeQuery);

      return {
        [Symbol.asyncIterator]() {
          return {
            next() {
              if (pendingError) {
                const error = pendingError;
                pendingError = null;
                return Promise.reject(error);
              }
              if (queue.length > 0) {
                return syncThenable({ value: queue.shift()!, done: false });
              }
              if (closed) {
                return syncThenable({
                  value: undefined as FunctionReturnType<Query>,
                  done: true,
                });
              }
              return new Promise((resolve, reject) => {
                nextResolve = resolve;
                nextReject = reject;
              });
            },
            return() {
              disposeQuery();
              return syncThenable({
                value: undefined as FunctionReturnType<Query>,
                done: true,
              });
            },
          };
        },
      } as unknown as FunctionReturnType<Query> | undefined;
    },
    {
      name: "convex-query",
    },
  );

  onCleanup(() => activeDispose?.());

  return Object.assign(value, {
    status: () => {
      value();
      return status();
    },
    ready: () => {
      value();
      return status() === "ready" || status() === "disabled";
    },
  });
}
