/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as areas from "../areas.js";
import type * as assistant from "../assistant.js";
import type * as auth from "../auth.js";
import type * as authOrigins from "../authOrigins.js";
import type * as automations from "../automations.js";
import type * as collaboration from "../collaboration.js";
import type * as crons from "../crons.js";
import type * as http from "../http.js";
import type * as items from "../items.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_automationEvents from "../lib/automationEvents.js";
import type * as lib_board from "../lib/board.js";
import type * as lib_collaboration from "../lib/collaboration.js";
import type * as lib_recurrence from "../lib/recurrence.js";
import type * as lib_validation from "../lib/validation.js";
import type * as lib_validators from "../lib/validators.js";
import type * as maintenance from "../maintenance.js";
import type * as profiles from "../profiles.js";
import type * as progress from "../progress.js";
import type * as recurrence from "../recurrence.js";
import type * as seed from "../seed.js";
import type * as sharing from "../sharing.js";
import type * as tags from "../tags.js";
import type * as team from "../team.js";
import type * as waitlist from "../waitlist.js";
import type * as workspaces from "../workspaces.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  areas: typeof areas;
  assistant: typeof assistant;
  auth: typeof auth;
  authOrigins: typeof authOrigins;
  automations: typeof automations;
  collaboration: typeof collaboration;
  crons: typeof crons;
  http: typeof http;
  items: typeof items;
  "lib/auth": typeof lib_auth;
  "lib/automationEvents": typeof lib_automationEvents;
  "lib/board": typeof lib_board;
  "lib/collaboration": typeof lib_collaboration;
  "lib/recurrence": typeof lib_recurrence;
  "lib/validation": typeof lib_validation;
  "lib/validators": typeof lib_validators;
  maintenance: typeof maintenance;
  profiles: typeof profiles;
  progress: typeof progress;
  recurrence: typeof recurrence;
  seed: typeof seed;
  sharing: typeof sharing;
  tags: typeof tags;
  team: typeof team;
  waitlist: typeof waitlist;
  workspaces: typeof workspaces;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
};
