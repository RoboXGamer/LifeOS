import { Icon } from "../../Icon";
import "./InboxPanel.css";

export function InboxCapture(props: {
  id?: string;
  inputRef?: (element: HTMLInputElement) => void;
  value: string;
  onInput: (value: string) => void;
  onCapture: (title: string) => void;
}) {
  let input!: HTMLInputElement;
  return (
    <form
      class={[
        "inbox-item",
        "inbox-add",
        { "inbox-add--filled": !!props.value.trim() },
      ]}
      onSubmit={(event) => {
        event.preventDefault();
        const title = props.value.trim();
        if (title) props.onCapture(title);
      }}
      onClick={() => input.focus()}
    >
      <span>
        <Icon name="inbox" size={17} />
      </span>
      <Icon name="plus" size={18} />
      <input
        id={props.id}
        ref={(element) => {
          input = element;
          props.inputRef?.(element);
        }}
        value={props.value}
        maxlength="200"
        placeholder="Capture a thought…"
        aria-label="Capture without organizing"
        onInput={(event) => props.onInput(event.currentTarget.value)}
      />
    </form>
  );
}
