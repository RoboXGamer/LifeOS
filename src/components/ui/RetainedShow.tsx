import {
  Show,
  createContext,
  useContext,
  untrack,
  type Accessor,
  type Element,
} from "solid-js";
import { createRetained } from "./motion/presence";
export const RetainedOpen = createContext<Accessor<boolean>>(() => true);

type Props<T, K extends boolean> = {
  when: T | undefined | null | false;
  keyed?: K;
  children:
    | Element
    | ((
        value: K extends true ? NonNullable<T> : Accessor<NonNullable<T>>,
      ) => Element);
};
export function RetainedShow<T, K extends boolean = false>(props: Props<T, K>) {
  const retained = createRetained(() => props.when);
  const render = (value: unknown) => {
    const child = untrack(() => props.children);
    return typeof child === "function" && child.length
      ? (child as (value: unknown) => Element)(value)
      : (child as Element);
  };
  return (
    <RetainedOpen value={retained.open}>
      <Show
        when={props.keyed}
        fallback={<Show when={retained.value()}>{render}</Show>}
      >
        <Show when={retained.value()} keyed>
          {render}
        </Show>
      </Show>
    </RetainedOpen>
  );
}
export function useRetainedOpen() {
  return useContext(RetainedOpen);
}
