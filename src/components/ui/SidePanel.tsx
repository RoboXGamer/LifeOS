import { Show, type ParentProps } from "solid-js";
import { Icon } from "../../Icon";
import { trapTabKey } from "./focus";
import "./SidePanel.css";

type SidePanelProps = ParentProps<{
  id: string;
  side: "left" | "right";
  label: string;
  open: boolean;
  docked: boolean;
  expanded?: boolean;
  collapsed?: boolean;
  onCollapse: (collapsed: boolean) => void;
  onDismiss: () => void;
  dragging?: boolean;
  dropArea?: string;
  hostRef?: (el: HTMLDivElement) => void;
}>;

/** The slot animates. Its contents keep their width, focus order and draft. */
export function SidePanel(props: SidePanelProps) {
  const modal = () => !props.docked || !!props.expanded;
  const folded = () => !modal() && !!props.collapsed;
  const shown = () => props.open && !folded();
  const left = () => props.side === "left";
  const action = () =>
    (folded() ? "Reopen " : "Collapse ") + (left() ? "Inbox" : "inspector");

  return (
    <div
      ref={(el) => props.hostRef?.(el)}
      class="side-panel"
      data-side={props.side}
      data-docked={props.docked}
      data-open={props.open}
      data-folded={folded()}
      data-expanded={props.expanded || undefined}
      data-dragging={props.dragging || undefined}
      data-drop-area={props.dropArea}
      inert={!props.open}
    >
      <div
        class="side-panel-frame"
        onMouseDown={(event) => {
          if (modal() && event.target === event.currentTarget)
            props.onDismiss();
        }}
      >
        <aside
          class="side-panel-surface"
          role={modal() ? "dialog" : "complementary"}
          aria-modal={modal() ? "true" : undefined}
          aria-label={props.label}
          onKeyDown={(event) => {
            if (modal()) trapTabKey(event);
          }}
        >
          <div
            id={props.id}
            class={props.id}
            aria-hidden={shown() ? undefined : "true"}
            inert={!shown()}
          >
            {props.children}
          </div>
          <Show when={left() || !modal()}>
            <button
              type="button"
              class="side-panel-toggle"
              aria-label={action()}
              title={action()}
              aria-controls={props.id}
              aria-expanded={shown() ? "true" : "false"}
              onClick={() => props.onCollapse(!folded())}
            >
              <Icon
                name={left() !== folded() ? "chevronLeft" : "chevronRight"}
                size={16}
                strokeWidth={2.3}
              />
            </button>
          </Show>
        </aside>
      </div>
    </div>
  );
}
