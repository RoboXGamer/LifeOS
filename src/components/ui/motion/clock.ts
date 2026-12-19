interface MotionTimer {
  deadline: number;
  callback: () => void;
  timeout?: ReturnType<typeof setTimeout>;
}

/** Presentation time only. Network, identity and input deadlines stay real time. */
export class MotionClock {
  private rate = 1;
  private realAnchor = performance.now();
  private motionAnchor = this.realAnchor;
  private timers = new Set<MotionTimer>();

  get speed() {
    return this.rate;
  }
  get pending() {
    return this.timers.size;
  }
  now() {
    return (
      this.motionAnchor + (performance.now() - this.realAnchor) * this.rate
    );
  }
  setSpeed(rate: number) {
    if (!Number.isFinite(rate) || rate < 0.05 || rate > 1)
      throw new RangeError(
        "Motion speed must be between 0.05 and 1 (5%-100%).",
      );
    if (rate === this.rate) return;
    this.motionAnchor = this.now();
    this.realAnchor = performance.now();
    this.rate = rate;
    for (const timer of this.timers) {
      clearTimeout(timer.timeout);
      this.arm(timer);
    }
  }
  private arm(timer: MotionTimer) {
    timer.timeout = setTimeout(
      () => {
        if (!this.timers.delete(timer)) return;
        timer.callback();
      },
      Math.ceil(Math.max(0, timer.deadline - this.now()) / this.rate),
    );
  }
  after(milliseconds: number, callback: () => void) {
    const timer: MotionTimer = {
      deadline: this.now() + milliseconds,
      callback,
    };
    this.timers.add(timer);
    this.arm(timer);
    return () => {
      clearTimeout(timer.timeout);
      this.timers.delete(timer);
    };
  }
}

export const motionClock = new MotionClock();
export const motionNow = () => motionClock.now();
export const afterMotion = (milliseconds: number, callback: () => void) =>
  motionClock.after(milliseconds, callback);
