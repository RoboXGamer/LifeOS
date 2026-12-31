import { For, Show } from "solid-js";
import { Icon, type IconName } from "../Icon";
import { IconButton } from "../components/ui";
import "../pages/Areas.css";

export type AreaView = "grid" | "list";

export function AreaViewToggle(props: {
  view: AreaView;
  onChange: (view: AreaView) => void;
}) {
  return (
    <div class="area-view-toggle" role="group" aria-label="Area view">
      <For each={["grid", "list"] as const}>
        {(view) => {
          const label = view === "grid" ? "Grid view" : "List view";
          return (
            <IconButton
              size="compact"
              label={label}
              title={label}
              aria-pressed={props.view === view ? "true" : "false"}
              onClick={() => props.onChange(view)}
            >
              <Icon name={view} size={18} />
            </IconButton>
          );
        }}
      </For>
    </div>
  );
}

export function AreaArtwork(props: { icon: IconName }) {
  return (
    <div class="deco" aria-hidden="true">
      <div class="deco-blobs">
        <span class="shape shape-a" />
        <span class="shape shape-b" />
      </div>
      <Icon name={props.icon} size={40} strokeWidth={1.3} />
    </div>
  );
}

export function AreaCard(props: {
  name: string;
  reviewStatus?: string;
  color: string;
  icon: IconName;
  href: string;
  id?: string;
  motionKey?: string;
  pending?: boolean;
  moving?: boolean;
  target?: boolean;
  onArchive?: () => void;
  onMove?: (step: number) => void;
  first?: boolean;
  last?: boolean;
  onDragStart?: (event: DragEvent) => void;
  onDragEnd?: () => void;
  onDragOver?: (event: DragEvent) => void;
  onDragLeave?: (event: DragEvent & { currentTarget: HTMLElement }) => void;
  onDrop?: (event: DragEvent) => void;
}) {
  return (
    <article
      class={[
        "area-item",
        { "area-target": props.target, "area-moving": props.moving },
      ]}
      style={{ "--_deco-color": props.color }}
      data-motion-key={props.motionKey}
      data-drop-area={props.id}
      onDragOver={props.onDragOver}
      onDragLeave={props.onDragLeave}
      onDrop={props.onDrop}
    >
      <a
        class="area-card-link"
        draggable={props.onMove ? "true" : "false"}
        onDragStart={props.onDragStart}
        onDragEnd={props.onDragEnd}
        href={props.href}
        aria-label={`Open ${props.name}`}
        aria-description={props.reviewStatus || undefined}
        aria-disabled={props.pending ? "true" : undefined}
        onClick={(event) => {
          if (props.pending) event.preventDefault();
        }}
      />
      <AreaArtwork icon={props.icon} />
      <div class="area-title">
        <div class="area-card-heading">
          <h3 title={props.name}>{props.name}</h3>
          <Show when={props.reviewStatus}>
            <small>{props.reviewStatus}</small>
          </Show>
        </div>
        <div class="area-actions">
          <Show when={props.onMove}>
            <For each={[-1, 1]}>
              {(step) => {
                const label = () =>
                  `Move ${props.name} ${step === -1 ? "earlier" : "later"}`;
                const disabled = () => (step === -1 ? props.first : props.last);
                return (
                  <button
                    type="button"
                    class={step === -1 ? "move-earlier" : "move-later"}
                    title={label()}
                    aria-label={label()}
                    aria-disabled={disabled() ? "true" : "false"}
                    onClick={(event) => {
                      if (disabled()) return;
                      const button = event.currentTarget;
                      props.onMove?.(step);
                      queueMicrotask(() =>
                        button.focus({ preventScroll: true }),
                      );
                    }}
                  >
                    <Icon name="chevronRight" size={16} />
                  </button>
                );
              }}
            </For>
          </Show>
          <button
            type="button"
            aria-label={`Archive ${props.name}`}
            disabled={props.pending || !props.onArchive}
            onClick={() => props.onArchive?.()}
          >
            <Icon name="archive" size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}
