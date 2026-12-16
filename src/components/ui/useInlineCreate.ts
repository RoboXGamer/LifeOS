import { createSignal } from "solid-js";

/**
 * Shared state machine for inline-create cards:
 * a permanent `+` card swaps to an inline name form in the same box,
 * Enter submits through `onCreate`, Escape cancels back to the `+` card.
 * On failure the typed name is preserved and the form reopens focused
 * so the user can retry; on success the name clears.
 */
export function createInlineCreate(
  onCreate: (name: string) => Promise<boolean>,
) {
  const [open, setOpen] = createSignal(false);
  const [name, setName] = createSignal("");
  let input!: HTMLInputElement;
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
    setOpen(false);
    const saved = await onCreate(trimmed);
    if (saved) {
      setName("");
    } else {
      setName(trimmed);
      setOpen(true);
      queueMicrotask(() => input?.focus());
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    }
  };

  const inputRef = (element: HTMLInputElement) => {
    input = element;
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
  };
}
