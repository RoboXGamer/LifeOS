import { Show } from "solid-js";
import { Icon } from "../../Icon";
import "./TaskCompletion.css";

export function TaskCompletion(props: {
  title: string;
  done: boolean;
  disabled?: boolean;
  onToggle: (next: boolean) => void;
  onAssignments?: () => void;
}) {
  return (
    <Show
      when={props.onAssignments}
      fallback={
        <label
          class="task-completion"
          onClick={(event) => event.stopPropagation()}
        >
          <input
            type="checkbox"
            aria-label={`${props.done ? "Reopen" : "Complete"} ${props.title}`}
            disabled={props.disabled}
            checked={props.done}
            onChange={(event) => {
              const next = event.currentTarget.checked;
              // The optimistic item store owns the checked state and rollback.
              event.currentTarget.checked = props.done;
              props.onToggle(next);
            }}
          />
        </label>
      }
    >
      <button
        type="button"
        class="task-completion"
        disabled={props.disabled}
        aria-label={`Open assignments for ${props.title}`}
        title="Open assignments"
        onClick={(event) => {
          event.stopPropagation();
          props.onAssignments?.();
        }}
      >
        <Icon name="users" size={18} />
      </button>
    </Show>
  );
}
