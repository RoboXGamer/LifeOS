import {
  createSignal,
  createUniqueId,
  onSettled,
  Show,
  type ParentProps,
} from "solid-js";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import { toError } from "../../convex";
import { Icon, type IconName } from "../../Icon";

export type Team = NonNullable<
  FunctionReturnType<typeof api.collaboration.overview>
>;
export type Member = Team["members"][number];

export function useOperation() {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal("");
  const [notice, setNotice] = createSignal("");
  const run = async (operation: () => Promise<unknown>, message = "Saved") => {
    if (pending()) return false;
    setPending(true);
    setError("");
    setNotice("");
    try {
      await operation();
      setNotice(message);
      return true;
    } catch (reason) {
      setError(toError(reason).message);
      return false;
    } finally {
      setPending(false);
    }
  };
  const submit =
    (
      operation: (data: FormData) => Promise<unknown>,
      reset = true,
      message?: string,
    ) =>
    async (event: SubmitEvent) => {
      event.preventDefault();
      const form = event.currentTarget as HTMLFormElement;
      if ((await run(() => operation(new FormData(form)), message)) && reset)
        form.reset();
    };
  return { pending, error, notice, run, submit };
}

export function Feedback(props: {
  operations: ReturnType<typeof useOperation>;
}) {
  return (
    <>
      <Show when={props.operations.error()}>
        <p class="collab-error" role="alert">
          {props.operations.error()}
        </p>
      </Show>
      <Show when={props.operations.notice()}>
        <p class="collab-notice" role="status">
          {props.operations.notice()}
        </p>
      </Show>
    </>
  );
}

export function Card(props: ParentProps<{ title: string }>) {
  return (
    <section class="collab-card">
      <h3>{props.title}</h3>
      {props.children}
    </section>
  );
}

export function WorkspaceDialog(
  props: ParentProps<{
    title: string;
    onClose: () => void;
    pending?: boolean;
  }>,
) {
  const title = createUniqueId();
  let dialog!: HTMLDialogElement;
  onSettled(() => {
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  });
  return (
    <dialog
      ref={dialog}
      class="workspace-dialog"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!props.pending) props.onClose();
      }}
    >
      <header>
        <h3 id={title}>{props.title}</h3>
        <button
          type="button"
          aria-label="Close"
          disabled={props.pending}
          onClick={props.onClose}
        >
          <Icon name="close" size={19} />
        </button>
      </header>
      {props.children}
    </dialog>
  );
}

export function WorkspaceEmpty(
  props: ParentProps<{
    icon: IconName;
    title: string;
    text?: string;
  }>,
) {
  return (
    <div class="space-empty">
      <span class="space-empty-icon">
        <Icon name={props.icon} size={23} />
      </span>
      <h3>{props.title}</h3>
      <Show when={props.text}>
        <p>{props.text}</p>
      </Show>
      {props.children}
    </div>
  );
}

export function MemberAvatar(props: {
  name: string;
  color?: string;
  size?: "small";
}) {
  return (
    <span
      class={["space-avatar", props.size]}
      style={{ "--member-color": props.color }}
      aria-hidden="true"
    >
      {props.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function field(data: FormData, name: string) {
  return String(data.get(name) ?? "").trim();
}

export function useClock(interval = 60000) {
  const [now, setNow] = createSignal(Date.now());
  onSettled(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  });
  return now;
}
