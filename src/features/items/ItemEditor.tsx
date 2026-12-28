import {
  createSignal,
  createUniqueId,
  flush,
  For,
  lazy,
  Loading,
  Show,
  untrack,
} from "solid-js";
import type { Id } from "../../../convex/_generated/dataModel";
import { Field, Notice } from "../../components/ui";
import type {
  FinancialState,
  ItemInput,
  ItemPriority,
  ItemStatus,
  ItemType,
} from "./context";
import { itemTypes } from "./types";
import { ItemFormLayout } from "./ItemFormLayout";
import "./ItemInspector.css";

const NotePreview = lazy(() => import("./NotePreview"));
const statuses: ItemStatus[] = ["Todo", "In Progress", "Done"];

// Store and routing stay in the host. Each mount owns one draft.
export function ItemEditor(props: {
  initial?: ItemInput;
  initialAreaId?: string;
  initialParentId?: string;
  initialDueDate?: string;
  initialType?: ItemType;
  shared?: boolean;
  hasChildren?: boolean;
  areas: readonly { _id: string; name: string }[];
  parents: readonly { _id: string; areaId: string | null; title: string }[];
  tags: readonly { name: string }[];
  error?: string | null;
  clearError?: () => void;
  setDirty: (dirty: boolean) => void;
  onSave: (input: ItemInput) => Promise<boolean>;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const initial = untrack(() => props.initial);
  const [more, setMore] = createSignal(false);
  let titleInput!: HTMLInputElement;
  let typeInput!: HTMLSelectElement;
  const tagsId = createUniqueId();
  const shared = () => props.shared;
  const [title, setTitle] = createSignal(initial?.title ?? "");
  const [type, setType] = createSignal<ItemType | null>(
    initial?.type ??
      untrack(() => props.initialType ?? (shared() ? "Task" : null)),
  );
  const initialAreaId =
    initial?.areaId ?? untrack(() => props.initialAreaId) ?? "";
  const initialParentId =
    initial?.parentId ?? untrack(() => props.initialParentId) ?? "";
  const initialDueDate =
    initial?.dueDate ?? untrack(() => props.initialDueDate) ?? "";
  const [areaId, setAreaId] = createSignal<string>(initialAreaId);
  const [status, setStatus] = createSignal<ItemStatus>(
    initial?.status ?? "Todo",
  );
  const [priority, setPriority] = createSignal<string>(
    initial?.priority?.toString() ?? "",
  );
  const [dueDate, setDueDate] = createSignal(initialDueDate);
  const [amount, setAmount] = createSignal(initial?.amount?.toString() ?? "");
  const [financialState, setFinancialState] = createSignal<FinancialState>(
    initial?.financialState ??
      (initial?.type === "Income" ? "Expected" : "Planned"),
  );
  const [description, setDescription] = createSignal(
    initial?.description ?? "",
  );
  const [parentId, setParentId] = createSignal<string>(initialParentId);
  const [tags, setTags] = createSignal(initial?.tags.join(", ") ?? "");
  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const possibleParents = () =>
    props.parents.filter((item) => item.areaId === areaId());
  const moneyType = () => type() === "Expense" || type() === "Income";

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (saving()) return;
    const cleanTitle = title().trim();
    if (!cleanTitle) {
      setFormError("Give this Item a title.");
      titleInput.focus();
      return;
    }
    if (areaId() && !type()) {
      setFormError("Choose an Item type before assigning an Area.");
      typeInput.focus();
      return;
    }
    setFormError(null);
    setSaving(true);
    const saved = await props.onSave({
      title: cleanTitle,
      areaId: (areaId() || null) as Id<"areas"> | null,
      type: type(),
      status: type() === "Task" ? status() : null,
      priority:
        type() === "Task" && priority()
          ? (Number(priority()) as ItemPriority)
          : null,
      dueDate: dueDate() || null,
      amount: moneyType() && amount() ? Number(amount()) : null,
      financialState: moneyType()
        ? type() === "Expense"
          ? financialState() === "Spent"
            ? "Spent"
            : "Planned"
          : financialState() === "Received"
            ? "Received"
            : "Expected"
        : null,
      description: description().trim() || null,
      parentId: (parentId() || null) as Id<"items"> | null,
      tags: tags()
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    });
    setSaving(false);
    if (saved && more() && !initial) {
      props.setDirty(false);
      setTitle("");
      setDescription("");
      setAmount("");
      setStatus("Todo");
      setFinancialState(type() === "Income" ? "Expected" : "Planned");
      titleInput.focus();
    } else if (saved) {
      props.setDirty(false);
      flush();
      props.onSaved();
    }
  };

  return (
    <form
      class="item-form"
      onSubmit={submit}
      onInput={() => {
        props.setDirty(true);
        setFormError(null);
      }}
      onChange={() => props.setDirty(true)}
    >
      <ItemFormLayout
        onCancel={props.onCancel}
        saving={saving()}
        submitLabel={
          initial
            ? "Save changes"
            : props.initialType === "Event"
              ? "Create event"
              : "Create Item"
        }
      >
        <Show when={props.error}>
          {(message) => (
            <Notice
              tone="error"
              onDismiss={() => {
                setFormError(null);
                props.clearError?.();
              }}
            >
              {message()}
            </Notice>
          )}
        </Show>

        <Field label="Title" error={!title().trim() ? formError() : null}>
          <input
            ref={(el) => {
              titleInput = el;
              queueMicrotask(() => el.focus({ preventScroll: true }));
            }}
            class="ui-input ui-input--title"
            value={title()}
            maxlength="200"
            placeholder="What needs your attention?"
            aria-required="true"
            onInput={(event) => setTitle(event.currentTarget.value)}
          />
        </Field>

        <div class="item-form-grid">
          <Field label="Type" error={title().trim() ? formError() : null}>
            <select
              ref={typeInput}
              class="ui-input"
              value={type() ?? ""}
              onInput={(event) => {
                const nextType = (event.currentTarget.value ||
                  null) as ItemType | null;
                setType(nextType);
                if (nextType === "Expense") setFinancialState("Planned");
                if (nextType === "Income") setFinancialState("Expected");
              }}
            >
              <Show when={!shared()}>
                <option value="">Unsorted</option>
              </Show>
              <For
                each={
                  shared()
                    ? itemTypes.filter(
                        (type) => type !== "Expense" && type !== "Income",
                      )
                    : itemTypes
                }
              >
                {(itemType) => <option value={itemType}>{itemType}</option>}
              </For>
            </select>
          </Field>
          <Field label="Area">
            <select
              class="ui-input"
              value={areaId()}
              onInput={(event) => {
                const nextAreaId = event.currentTarget.value;
                if (nextAreaId !== areaId()) setParentId("");
                setAreaId(nextAreaId);
              }}
            >
              <option value="">
                {shared() ? "Unfiled shared Item" : "Inbox"}
              </option>
              <For each={props.areas}>
                {(area) => <option value={area._id}>{area.name}</option>}
              </For>
            </select>
          </Field>
        </div>
        <Show when={initial?.type && type() !== initial.type}>
          <p class="field-note">
            Changing type removes fields that the new type does not use when you
            save.
          </p>
        </Show>

        <Show when={type() === "Task"}>
          <div class="item-form-grid">
            <Show when={!shared()}>
              <Field label="Status">
                <select
                  class="ui-input"
                  value={status()}
                  onInput={(event) =>
                    setStatus(event.currentTarget.value as ItemStatus)
                  }
                >
                  <For each={statuses}>
                    {(itemStatus) => (
                      <option value={itemStatus}>{itemStatus}</option>
                    )}
                  </For>
                </select>
              </Field>
            </Show>
            <Field label="Priority">
              <select
                class="ui-input"
                value={priority()}
                onInput={(event) => setPriority(event.currentTarget.value)}
              >
                <option value="">None</option>
                <option value="1">High</option>
                <option value="2">Medium</option>
                <option value="3">Low</option>
              </select>
            </Field>
          </div>
        </Show>

        <Show when={moneyType()}>
          <div class="item-form-grid money-row">
            <Field label="Amount">
              <input
                class="ui-input"
                type="number"
                min="0"
                step="0.01"
                value={amount()}
                placeholder="0.00"
                onInput={(event) => setAmount(event.currentTarget.value)}
              />
            </Field>
            <Field label="Status">
              <select
                class="ui-input"
                value={financialState()}
                onInput={(event) =>
                  setFinancialState(event.currentTarget.value as FinancialState)
                }
              >
                <Show
                  when={type() === "Expense"}
                  fallback={
                    <>
                      <option value="Expected">Expected</option>
                      <option value="Received">Received</option>
                    </>
                  }
                >
                  <option value="Planned">Planned</option>
                  <option value="Spent">Spent</option>
                </Show>
              </select>
            </Field>
          </div>
        </Show>

        <div class="item-form-grid">
          <Field label="Due date">
            <input
              class="ui-input"
              type="date"
              value={dueDate()}
              onInput={(event) => setDueDate(event.currentTarget.value)}
            />
          </Field>
          <Field label="Parent">
            <select
              class="ui-input"
              value={parentId()}
              disabled={props.hasChildren || !areaId()}
              onInput={(event) => {
                const nextParentId = event.currentTarget.value;
                setParentId(nextParentId);
              }}
            >
              <option value="">None</option>
              <For each={possibleParents()}>
                {(parent) => <option value={parent._id}>{parent.title}</option>}
              </For>
            </select>
          </Field>
        </div>
        <Show when={props.hasChildren}>
          <p class="field-note">
            This Item is a parent, so it cannot be nested under another Item.
          </p>
        </Show>

        <Field label="Tags" hint="Separate tags with commas.">
          <input
            class="ui-input item-tags-input"
            value={tags()}
            list={tagsId}
            placeholder="urgent, waiting, reference"
            onInput={(event) => setTags(event.currentTarget.value)}
          />
          <datalist id={tagsId}>
            <For each={props.tags}>{(tag) => <option value={tag.name} />}</For>
          </datalist>
        </Field>

        <Field label="Description">
          <textarea
            class="ui-input ui-textarea"
            rows="5"
            maxlength="5000"
            placeholder="Add context, notes, or the next useful detail."
            value={description()}
            onKeyDown={(event) => {
              if (
                !(event.ctrlKey || event.metaKey) ||
                event.altKey ||
                !["b", "i"].includes(event.key.toLowerCase())
              )
                return;
              event.preventDefault();
              const input = event.currentTarget;
              const mark = event.key.toLowerCase() === "b" ? "**" : "*";
              const start = input.selectionStart,
                end = input.selectionEnd;
              if (input.value.length + mark.length * 2 > input.maxLength)
                return;
              input.setRangeText(
                mark + input.value.slice(start, end) + mark,
                start,
                end,
              );
              input.setSelectionRange(start + mark.length, end + mark.length);
              setDescription(input.value);
            }}
            onInput={(event) => setDescription(event.currentTarget.value)}
          />
        </Field>

        <Show when={description().trim()}>
          <details class="note-draft">
            <summary>Markdown preview</summary>
            <Loading fallback={<p>Loading preview…</p>}>
              <NotePreview text={description()} change={setDescription} />
            </Loading>
          </details>
        </Show>
        <Show when={!initial}>
          <label class="item-create-more">
            <input
              type="checkbox"
              checked={more()}
              onChange={(e) => setMore(e.currentTarget.checked)}
            />{" "}
            Create more
          </label>
        </Show>
      </ItemFormLayout>
    </form>
  );
}
