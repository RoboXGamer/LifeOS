import { createEffect, createSignal, flush, type Accessor } from "solid-js";
import { createFailedCaptures } from "./failedCaptures";

/**
 * Shared state machine for inline-create cards:
 * a permanent `+` card swaps to an inline name form in the same box,
 * Enter submits through `onCreate`, Escape cancels back to the `+` card.
 * On failure the typed name is preserved and the form reopens focused
 * so the user can retry; on success the name clears.
 */
export function createInlineCreate(
  onCreate: (name: string) => Promise<boolean>,
  scope: Accessor<string>,
  kind: string,
) {
  const failures = createFailedCaptures<string>(scope, kind);
  const [open, setOpen] = createSignal(false);
  const [name, setName] = createSignal("");
  createEffect(scope, (current, previous) => {
    if (!previous || current === previous) return;
    if (name().trim()) failures.add(previous, name().trim());
    setName("");
    setOpen(false);
  });
  let addButton!: HTMLButtonElement;

  const openCreate = () => setOpen(true);

  const cancel = () => {
    setName("");
    setOpen(false);
    queueMicrotask(() => addButton?.focus());
  };

  // Blur dismisses an empty draft without taking focus from the next control.
  const onBlur = () => {
    if (!open() || name().trim()) return;
    setName("");
    setOpen(false);
  };

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const trimmed = name().trim();
    if (!trimmed) return;
    const workspace = scope();
    setOpen(false);
    setName("");
    // Remove the draft before the optimistic row is inserted. Otherwise
    // Solid can hold the draft open until the create action resolves.
    flush();
    const saved = await onCreate(trimmed);
    if (!saved) failures.add(workspace, trimmed);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    }
  };

  const inputRef = (element: HTMLInputElement) => {
    queueMicrotask(() => element.focus());
  };

  const addButtonRef = (element: HTMLButtonElement) => {
    addButton = element;
  };

  return {
    open,
    name,
    setName,
    openCreate,
    cancel,
    submit,
    onKeyDown,
    onBlur,
    inputRef,
    addButtonRef,
    failures,
    retry: onCreate,
  };
}
