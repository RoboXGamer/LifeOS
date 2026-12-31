import { createSignal, onSettled, Show } from "solid-js";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { Button, Field, Notice } from "../components/ui";
import { createMutation, userError } from "../convex";

export function useReviewClock() {
  const [now, setNow] = createSignal(Date.now());
  onSettled(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 60_000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  });
  return now;
}

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function reviewLabel(area: Doc<"areas">, now: number) {
  const plan = area.checkIn;
  if (!plan) return "";
  if (plan.paused) return "Check-ins paused";
  if (plan.nextAt <= now) return "Check-in due";
  return `Next check-in ${formatDate(plan.nextAt)}`;
}

export function AreaReview(props: { area: Doc<"areas"> }) {
  const now = useReviewClock();
  const save = createMutation(api.areas.review);
  const [error, setError] = createSignal("");
  const plan = () => props.area.checkIn;

  const update = async (choice: Parameters<typeof save>[0]["choice"]) => {
    setError("");
    try {
      await save({
        areaId: props.area._id,
        expectedUpdatedAt: props.area.updatedAt,
        choice,
      });
    } catch (reason) {
      setError(userError(reason, "Could not update this check-in. Try again."));
    }
  };

  return (
    <details class="area-review">
      <summary>{reviewLabel(props.area, now()) || "Set a check-in"}</summary>
      <Show when={plan()?.lastAt}>
        {(last) => <p>Last check-in {formatDate(last())}</p>}
      </Show>
      <div class="area-review-controls">
        <Field label="Check-in interval">
          <select
            disabled={save.pending()}
            value={String(plan()?.days ?? "off")}
            onChange={(event) => {
              const value = event.currentTarget.value;
              event.currentTarget.value = String(plan()?.days ?? "off");
              void update(
                value === "off" ? "off" : (Number(value) as 7 | 14 | 30),
              );
            }}
          >
            <option value="off">Off</option>
            <option value="7">Every week</option>
            <option value="14">Every 2 weeks</option>
            <option value="30">Every 30 days</option>
          </select>
        </Field>
        <Show when={plan()}>
          <Show when={!plan()?.paused}>
            <Button
              variant="secondary"
              disabled={save.pending()}
              onClick={() => void update("check")}
            >
              Mark checked in
            </Button>
          </Show>
          <Button
            variant="secondary"
            disabled={save.pending()}
            onClick={() => void update(plan()?.paused ? "resume" : "pause")}
          >
            {plan()?.paused ? "Resume" : "Pause"}
          </Button>
        </Show>
      </div>
      <Show when={error()}>
        {(message) => <Notice tone="error">{message()}</Notice>}
      </Show>
    </details>
  );
}
