import { createContext, Show, useContext } from "solid-js";
import { ActionMenu } from "../../components/ui/ActionMenu";
import type { ItemView } from "./context";

type Task = Pick<ItemView, "_id" | "title" | "status" | "type">;

// The Area supplies commands and controls which row is open, including right-click.
export const TaskActionsContext = createContext<{
  enabled: boolean;
  current: string;
  setCurrent: (id: string) => void;
  open: (id: Task["_id"], mode?: "edit") => void;
  toggle: (id: Task["_id"], done: boolean) => void;
  archive: (task: Task) => void;
} | null>(null);

export function TaskActions(props: { item: Task }) {
  const commands = useContext(TaskActionsContext);
  if (!commands) return null;
  const task = () => props.item;
  return (
    <Show
      when={
        commands.enabled &&
        task().type === "Task" &&
        !task()._id.startsWith("temp-")
      }
    >
      <ActionMenu
        label={`Task actions for ${task().title}`}
        triggerClass="ui-icon-btn task-actions-trigger"
        open={commands.current === task()._id}
        onOpenChange={(open) => {
          if (open) commands.setCurrent(task()._id);
          else if (commands.current === task()._id) commands.setCurrent("");
        }}
        actions={[
          { label: "Open details", onSelect: () => commands.open(task()._id) },
          {
            label: "Edit task",
            icon: "edit",
            onSelect: () => commands.open(task()._id, "edit"),
          },
          {
            label: task().status === "Done" ? "Reopen" : "Mark done",
            icon: "checkSquare",
            onSelect: () =>
              commands.toggle(task()._id, task().status !== "Done"),
          },
          {
            label: "Archive task",
            icon: "archive",
            danger: true,
            onSelect: () => commands.archive(task()),
          },
        ]}
      />
    </Show>
  );
}
