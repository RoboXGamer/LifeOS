import { Show, type Element as SolidElement, type ParentProps } from "solid-js";
import {
  Root as DialogRoot,
  Portal as DialogPortal,
  Content as DialogContent,
  Overlay as DialogOverlay,
  Title as DialogTitle,
  Description as DialogDescription,
  CloseButton as DialogCloseButton,
} from "@kobalte/core/dialog";
import {
  Root as AlertDialogRoot,
  Portal as AlertDialogPortal,
  Content as AlertDialogContent,
  Overlay as AlertDialogOverlay,
  Title as AlertDialogTitle,
  Description as AlertDialogDescription,
} from "@kobalte/core/alert-dialog";
import { Icon, type IconName } from "../../Icon";
import { useRetainedOpen } from "./RetainedShow";
import { createMotionRef } from "./motion/ref";
import { PendingRegion } from "./PendingRegion";
import { Loading } from "solid-js";
import "./ui.css";
import "./motion/motion.css";

/**
 * Accessible modal dialog built on Kobalte (focus trap, escape,
 * scroll lock, aria wiring). Use `alert` for destructive confirms.
 * `docked` renders a full-height side panel instead of a centered box.
 */
export function Modal(
  props: ParentProps<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: SolidElement;
    alert?: boolean;
    docked?: boolean;
    mount?: HTMLElement;
    icon?: IconName;
    showCloseButton?: boolean;
    closeDisabled?: boolean;
    hideTitle?: boolean;
    class?: string;
  }>,
) {
  const retainedOpen = useRetainedOpen();
  const open = () => props.open && retainedOpen();
  const motionRef = createMotionRef();
  const overlayClass = () =>
    `ui-dialog-overlay ${props.docked ? "ui-dialog-overlay--docked" : ""}`;
  const contentClass = () =>
    `ui-dialog-content ${props.docked ? "ui-dialog-content--docked" : ""} ${props.class ?? ""}`;
  const titleClass = () =>
    props.hideTitle ? "ui-dialog-title ui-sr-only" : "ui-dialog-title";
  const header = () => props.icon || props.showCloseButton;
  return (
    <Show
      when={props.alert}
      fallback={
        <DialogRoot
          open={open()}
          onOpenChange={(open: boolean) => props.onOpenChange(open)}
          modal
        >
          <DialogPortal mount={props.mount}>
            <DialogOverlay class={overlayClass()} />
            <DialogContent
              ref={motionRef}
              class={contentClass()}
              inert={!open()}
            >
              <Show
                when={header()}
                fallback={
                  <DialogTitle class={titleClass()}>{props.title}</DialogTitle>
                }
              >
                <div class="ui-dialog__header">
                  <Show when={props.icon}>
                    {(icon) => (
                      <span class="ui-dialog__icon-tile">
                        <Icon name={icon()} size={18} />
                      </span>
                    )}
                  </Show>
                  <DialogTitle class={titleClass()}>{props.title}</DialogTitle>
                  <Show when={props.showCloseButton}>
                    <DialogCloseButton
                      class="ui-icon-btn"
                      aria-label="Close"
                      disabled={props.closeDisabled}
                    >
                      <Icon name="close" size={18} />
                    </DialogCloseButton>
                  </Show>
                </div>
              </Show>
              <Loading fallback={<PendingRegion variant="text" count={1} />}>
                <Show when={props.description}>
                  <DialogDescription class="ui-dialog__description">
                    {props.description}
                  </DialogDescription>
                </Show>
              </Loading>
              <Loading fallback={<PendingRegion />}>{props.children}</Loading>
            </DialogContent>
          </DialogPortal>
        </DialogRoot>
      }
    >
      <AlertDialogRoot
        open={open()}
        onOpenChange={(open: boolean) => props.onOpenChange(open)}
        modal
      >
        <AlertDialogPortal mount={props.mount}>
          <AlertDialogOverlay class={overlayClass()} />
          <AlertDialogContent
            ref={motionRef}
            class={contentClass()}
            inert={!open()}
          >
            <AlertDialogTitle class={titleClass()}>
              {props.title}
            </AlertDialogTitle>
            <Loading fallback={<PendingRegion variant="text" count={1} />}>
              <Show when={props.description}>
                <AlertDialogDescription class="ui-dialog__description">
                  {props.description}
                </AlertDialogDescription>
              </Show>
            </Loading>
            <Loading fallback={<PendingRegion />}>{props.children}</Loading>
          </AlertDialogContent>
        </AlertDialogPortal>
      </AlertDialogRoot>
    </Show>
  );
}
