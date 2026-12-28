# Removing legacy Module and Cycle data

The current schema removes `areas.groups`, `items.moduleKey`, and
`items.cycleKey`. Existing deployments must be migrated before the new schema
can be deployed. Run the following separately for each target deployment; do not
point a development cleanup at production by accident.

1. Pause other deployments and old clients that can create Modules or Cycles.
   Prepare an intermediate deployment of this code using the previous versions
   of `convex/schema.ts` and `convex/lib/validators.ts` from commit `df4b38e`.
   Copy `migrations/removeGroupsMigration.ts` to `convex/removeGroupsMigration.ts`
   and change its server import to `./_generated/server` for this deployment.
   This keeps the legacy schema and return validators for the migration, while
   the current `convex/items.ts` removes the mutations that create new groups.
2. Deploy that intermediate version. Run the internal function
   `removeGroupsMigration:cleanPage` for each table, starting with
   `{"table":"areas","cursor":null}` and then
   `{"table":"items","cursor":null}`. For each table, repeat with the
   returned `cursor` until `isDone` is true. The function scans at most 100
   records per call and removes only the three legacy fields.
3. Run both scans again from `cursor: null` and verify the total `changed`
   across every page is zero. Deploy the current strict schema and validators,
   then remove the temporary `convex/removeGroupsMigration.ts` function and
   deploy again. The migration source remains under `migrations/` for any
   other deployment that still needs the one-time cleanup.

`pnpm exec convex run removeGroupsMigration:cleanPage <json>` targets the
configured development deployment by default; Convex also supports explicit
deployment selection. Confirm the target before running it. This cleanup is
irreversible for the removed Module and Cycle metadata. It does not delete
Areas, Items, parent-child links, board configuration or due dates.
