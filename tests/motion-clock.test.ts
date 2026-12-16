import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionClock } from "../src/components/ui/motion/clock";

beforeEach(() =>
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] }),
);
afterEach(() => vi.useRealTimers());

describe("motion presentation clock", () => {
  it("keeps normal presentation deadlines unchanged", () => {
    const clock = new MotionClock();
    const done = vi.fn();
    clock.after(180, done);
    vi.advanceTimersByTime(179);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledOnce();
    expect(clock.pending).toBe(0);
  });
  it("stretches a 120ms animation deadline to 1200ms at ten percent", () => {
    const clock = new MotionClock();
    clock.setSpeed(0.1);
    const done = vi.fn();
    clock.after(120, done);
    vi.advanceTimersByTime(1199);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledOnce();
  });
  it("reschedules the remaining deadline when slowed during playback", () => {
    const clock = new MotionClock();
    const done = vi.fn();
    clock.after(180, done);
    vi.advanceTimersByTime(60);
    clock.setSpeed(0.1);
    expect(clock.now()).toBe(60);
    vi.advanceTimersByTime(1199);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledOnce();
    expect(clock.now()).toBe(180);
  });
  it("preserves progress and accelerates pending cleanup when reset", () => {
    const clock = new MotionClock();
    clock.setSpeed(0.1);
    const done = vi.fn();
    clock.after(180, done);
    vi.advanceTimersByTime(200);
    expect(clock.now()).toBe(20);
    clock.setSpeed(1);
    vi.advanceTimersByTime(159);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledOnce();
    expect(clock.now()).toBe(180);
  });
  it("cancels timers after multiple rate changes without stale callbacks", () => {
    const clock = new MotionClock();
    const done = vi.fn();
    const cancel = clock.after(180, done);
    clock.setSpeed(0.1);
    vi.advanceTimersByTime(200);
    clock.setSpeed(0.5);
    cancel();
    cancel();
    vi.runAllTimers();
    expect(done).not.toHaveBeenCalled();
    expect(clock.pending).toBe(0);
  });
  it("rejects invalid rates without changing existing deadlines", () => {
    const clock = new MotionClock();
    const done = vi.fn();
    clock.after(180, done);
    for (const rate of [0, -1, NaN, Infinity, 0.01, 2])
      expect(() => clock.setSpeed(rate)).toThrow(RangeError);
    expect(clock.speed).toBe(1);
    vi.advanceTimersByTime(180);
    expect(done).toHaveBeenCalledOnce();
  });
});
