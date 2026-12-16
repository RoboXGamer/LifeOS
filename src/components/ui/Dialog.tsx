import { Show, type Element, type ParentProps } from "solid-js";
import { Dialog } from "@kobalte/core/dialog";
import { AlertDialog } from "@kobalte/core/alert-dialog";
import "./ui.css";

/**
 * Accessible modal dialog built on Kobalte (focus trap, escape,
 * scroll lock, aria wiring). Use `alert` for destructive confirms.
 */
export function Modal(
  props: ParentProps<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: Element;
    alert?: boolean;
  }>,
) {
  return (
    <Show
      when={props.alert}
      fallback={
        <Dialog
          open={props.open}
          onOpenChange={(open: boolean) => props.onOpenChange(open)}
          modal
        >
          <Dialog.Portal>
            <Dialog.Overlay class="ui-dialog-overlay" />
            <Dialog.Content class="ui-dialog-content">
              <Dialog.Title class="ui-dialog-title">{props.title}</Dialog.Title>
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
        <AlertDialog.Portal>
          <AlertDialog.Overlay class="ui-dialog-overlay" />
          <AlertDialog.Content class="ui-dialog-content">
            <AlertDialog.Title class="ui-dialog-title">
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
