# Life OS

Life OS helps you capture thoughts and commitments quickly and see which parts of your life need attention. Start with a title in Inbox, organize it into an Area when you're ready, and find it again using Area filters, tags, or dates.

The frontend is a Solid 2 and TypeScript SPA built with Vite and routed with `@solidjs/router`. Convex stores and syncs the data. Better Auth creates cloud-backed anonymous sessions and supports permanent accounts. Netlify serves the frontend with an SPA fallback for direct links.

## Run locally

Use pnpm and a Node.js version supported by Vite (`20.19+` on Node 20, or `22.12+`). From this checkout, run `pnpm install`.

Connect to a Convex development deployment. If you own the deployment and need to push backend changes or generate API types, run `pnpm exec convex dev` in a separate terminal. This command watches the backend and pushes changes to the configured development deployment. For frontend-only work, you can use an already configured development deployment.

Set these public endpoints in `.env.local` for the same deployment:

| Variable               | Used for                  |
| ---------------------- | ------------------------- |
| `VITE_CONVEX_URL`      | Convex queries and writes |
| `VITE_CONVEX_SITE_URL` | Better Auth HTTP routes   |

For a fresh deployment, set `BETTER_AUTH_SECRET` on the Convex deployment. Make sure `SITE_URL` matches the frontend origin and add any other allowed origins to the comma-separated `TRUSTED_ORIGINS`. The local origin defaults to `http://localhost:5173`. Keep auth secrets and deployment keys out of `VITE_*` variables.

Run `pnpm dev`. The root `/` shows the waitlist page. Open `/app` directly to try the app with an anonymous account, or `/app/login` to sign in or create a permanent account.

## Checks

| Command                            | What it checks                           |
| ---------------------------------- | ---------------------------------------- |
| `pnpm run build`                   | Frontend TypeScript and production build |
| `pnpm exec tsc -p convex --noEmit` | Convex TypeScript                        |
| `pnpm test:collaboration`          | Collaboration, access, and routines      |
| `pnpm test:capture`                | Inbox and Area creation in local Chrome  |
| `pnpm run ready`                   | Repository formatting and frontend build |

### Check the refactored components

Open `/dev/components` under Vite. The gallery uses local fixtures and stays out of production builds. The following scripts exercise Chrome against the local Vite and Convex ports. Each run starts with a fresh browser profile. Created examples stay in that anonymous local workspace.

| Command | Coverage |
| --- | --- |
| `node tests/area-views.mjs` | Table, Board, Calendar, filters, layout and navigation |
| `node tests/product-polish.mjs` | Delayed subscriptions, rapid entry, docked inspector geometry, draft recovery and tag menus |
| `node tests/product-polish.mjs --narrow` | Narrow lanes, modal inspector and reachable actions |
| `node tests/editor-agenda.mjs` | Production editor in the gallery, date selection, completion and week boundaries |
| `node tests/workspace-controls.mjs` | Workspace and tag menu placement, Escape and keyboard focus |

### Review capture frame by frame

Run `pnpm test:capture` with Chrome installed, FFmpeg on PATH, Vite on localhost:5173 and local Convex on ports 3210 and 3211. Each run uses a fresh anonymous workspace and leaves its sample Items and Areas in the local development database. It clicks the plus controls, types one character at a time, submits with Enter, cancels with Escape and reloads to verify persistence.

Use `pnpm test:capture --narrow` for a 390 × 844 viewport, `--reduced` for reduced motion or `--slow` to delay incoming Convex messages by 350 ms. The slow desktop run also switches fields during a save.

Open `index.html` in the printed `test-results/capture-*` folder. Jump to an action and use the arrow keys to step through recorded frames. The folder also holds `capture.mp4`, PNG checkpoints, frame timestamps, layout samples and motion measurements. Chrome can skip unchanged or busy frames. The video uses the original timestamps and repeats frames for playback. The test checks layout and focus separately on animation frames.

## Project docs

- [Vision](./VISION.md) explains the problem Life OS is designed to solve.
- [V1 scope](./V1_SCOPE_REV2.md) defines the product and data rules.
- [User flows](./docs/user-flows.md) describes the current app experience.
- [Collaboration](./docs/collab.md) describes shared Workspaces, sharing, and productivity tools.
- [Launch plan](./PLAN.md) tracks remaining work and release checks.
- [Contributor guidance](./AGENTS.md) maps the code and Solid 2 conventions.
