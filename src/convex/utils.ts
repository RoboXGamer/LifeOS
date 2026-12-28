import type { Accessor } from "solid-js";

export type MaybeAccessor<T> = T | Accessor<T>;

export function resolveValue<T>(value: MaybeAccessor<T>): T {
  return typeof value === "function" ? (value as Accessor<T>)() : value;
}

export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/** Avoid exposing server stack traces and request identifiers in the UI. */
export function userError(error: unknown, fallback: string): string {
  const message = toError(error).message;
  const known = message.match(/(?:Uncaught Error: |^)([^\n\r]+)(?:\r?\n|$)/)?.[1];
  if (known && /^(That |A Workspace |Please |Choose |Enter |Name |Title |An? (?:Item|Area|Tag)|Cannot |You |This )/i.test(known) && known.length < 200) return known;
  return fallback;
}

export interface CreateQueryOptions<T> {
  initialValue?: T;
}
