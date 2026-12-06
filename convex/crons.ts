import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval(
  "generate recurring items",
  { minutes: 1 },
  internal.recurrence.tick,
  {},
);
crons.interval(
  "run workspace automations",
  { minutes: 1 },
  internal.automations.tick,
  {},
);

export default crons;
