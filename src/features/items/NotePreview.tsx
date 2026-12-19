import { createMemo } from "solid-js";
import { renderNote, toggleLine } from "./markdown";
import "highlight.js/styles/github.css";
import "./NotePreview.css";

export default function NotePreview(props: {
  text: string;
  change?: (next: string) => void;
}) {
  const html = createMemo(() => renderNote(props.text, !!props.change));
  return (
    <div
      class="note-preview"
      innerHTML={html()}
      onClick={async (event) => {
        const button = (event.target as HTMLElement).closest("button");
        if (!button) return;
        if (button.dataset.line !== undefined)
          props.change?.(toggleLine(props.text, Number(button.dataset.line)));
        if (button.hasAttribute("data-copy")) {
          try {
            await navigator.clipboard.writeText(
              button.closest(".note-code")?.querySelector("code")
                ?.textContent ?? "",
            );
            button.textContent = "Copied";
          } catch {
            button.textContent = "Select code to copy";
          }
        }
      }}
    />
  );
}
