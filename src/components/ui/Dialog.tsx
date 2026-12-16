import { Show, type Element as SolidElement, type ParentProps } from "solid-js";
import { Dialog } from "@kobalte/core/dialog";
import { AlertDialog } from "@kobalte/core/alert-dialog";
import { Icon, type IconName } from "../../Icon";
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
        <Dialog
          open={props.open}
          onOpenChange={(open: boolean) => props.onOpenChange(open)}
          modal
        >
          <Dialog.Portal mount={props.mount}>
            <Dialog.Overlay class={overlayClass()} />
            <Dialog.Content class={contentClass()}>
              <Show
                when={header()}
                fallback={
                  <Dialog.Title class={titleClass()}>
                    {props.title}
                  </Dialog.Title>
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
                  <Dialog.Title class={titleClass()}>
                    {props.title}
                  </Dialog.Title>
                  <Show when={props.showCloseButton}>
                    <Dialog.CloseButton
                      class="ui-icon-btn"
                      aria-label="Close"
                      disabled={props.closeDisabled}
                    >
                      <Icon name="close" size={18} />
                    </Dialog.CloseButton>
                  </Show>
                </div>
              </Show>
              <Show when={props.description}>
                <Dialog.Description class="ui-dialog__description">
                  {props.description}
                </Dialog.Description>
              </Show>
              {props.children}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog>
      }
    >
      <AlertDialog
        open={props.open}
        onOpenChange={(open: boolean) => props.onOpenChange(open)}
        modal
      >
        <AlertDialog.Portal mount={props.mount}>
          <AlertDialog.Overlay class={overlayClass()} />
          <AlertDialog.Content class={contentClass()}>
            <AlertDialog.Title class={titleClass()}>
              {props.title}
            </AlertDialog.Title>
            <Show when={props.description}>
              <AlertDialog.Description class="ui-dialog__description">
                {props.description}
              </AlertDialog.Description>
            </Show>
            {props.children}
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog>
    </Show>
  );
}
