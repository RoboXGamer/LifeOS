import type { ParentProps } from "solid-js";
import { Button } from "../../components/ui";

/** Keep actions within reach while the fields scroll independently. */
export function ItemFormLayout(
  props: ParentProps<{
    submitLabel: string;
    saving?: boolean;
    onCancel: () => void;
  }>,
) {
  return (
    <>
      <div class="item-form-fields">{props.children}</div>
      <footer>
        <Button type="button" onClick={props.onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" pending={props.saving}>
          {props.submitLabel}
        </Button>
      </footer>
    </>
  );
}
