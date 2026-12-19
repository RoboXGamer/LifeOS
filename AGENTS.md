## Codebase overview

Life OS is a capture-first personal balance app. See [README.md](./README.md) for local setup, [V1_SCOPE_REV2.md](./V1_SCOPE_REV2.md) for product rules, and [PLAN.md](./PLAN.md) for launch work.

- [`src/router.tsx`](./src/router.tsx) uses `@solidjs/router` 2. `/` renders the public waitlist landing page. `/app` opens Areas and hosts Area detail and calendar, Today, Upcoming, Tags, Archive, Search, and Login.
- [`src/App.tsx`](./src/App.tsx) owns the shared shell, including the global Inbox, keyboard Search, Workspace menu, and route-aware Item inspector.
- [`src/auth/`](./src/auth/) adapts the vanilla Better Auth client to Solid and bootstraps the anonymous identity and profile. [`src/features/`](./src/features/) holds the Workspace and Item models and UI.
- [`src/convex/`](./src/convex/) bridges Convex subscriptions into Solid 2 computations. Feature stores use Convex results as their base and apply optimistic edits with Solid actions.
- [`convex/`](./convex/) owns the schema, domain validation, and authorization. Enforce Workspace ownership on the server and use the shared helpers in [`convex/lib/auth.ts`](./convex/lib/auth.ts).

## Solid 2

Use the installed Solid 2 version and its source and docs when checking API behavior. The local reference checkout is here:

```text
C:\Users\A5IN\Coding\reference\upstream-reference\solid2
```

Start with:

```text
documentation/solid-2.0/MIGRATION.md
documentation/solid-2.0/README.md
packages/solid/CHEATSHEET.md
examples/
```

Patterns used in this codebase:

- Split `createEffect(compute, effect)`. The first function declares dependencies and the second performs side effects.
- The default `<For>` callback receives the row value. With a custom key such as `keyed={(item) => item._id}`, the callback receives a row accessor.
- `createQuery` streams Convex updates into a Solid async computation. Honor its subscription cleanup and `Loading`/`Errored` behavior when changing the adapter.
- Use a single optimistic layer per mutation. When a Solid optimistic store owns the UI update, let the Convex subscription reconcile it.

Run `pnpm run build` for frontend changes and `pnpm exec tsc -p convex --noEmit` for Convex changes. Use the configured development deployment for manual checks.
