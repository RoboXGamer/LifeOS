# Shared motion in Life OS

The GSAP workflow is implemented across loading, optimistic creation, lists,
panels and dialogs. The original plan is
[global-transitions-plan.md](C:/Users/A5IN/Coding/Workspace/experiments/lifeos-refinement-audit/plans/global-transitions-plan.md).
The existing product layout and colors are preserved.

All timing, easing, distance and stagger values come from [tokens.css](../src/tokens.css).
[policy.ts](../src/components/ui/motion/policy.ts) converts CSS durations and
curves for GSAP, including zero durations and the seconds/milliseconds units.
[engine.ts](../src/components/ui/motion/engine.ts) is the only GSAP registration
and import point. It uses core, Flip and CustomEase from the pinned package.

The JavaScript and CSS policies respect the operating system's reduced-motion
setting. Applications can also call the shared API.

```ts
import { setMotionMode, refreshMotionPolicy } from "./components/ui";

setMotionMode("off");
setMotionMode("normal");
refreshMotionPolicy(); // After editing CSS motion tokens at runtime.
```

Normal mode continues to honor OS reduced motion. Changes settle active work,
clear owned transforms and finalize outgoing panels. No user settings screen was
added.

## Development slow motion

Open the app on the Vite development server, then use DevTools Console:

```js
lifeosMotion.speed(0.1); // 10% playback (ten times slower)
lifeosMotion.speed(0.25); // 25%, including animations already running
lifeosMotion.status(); // Current speed and pending presentation timers
lifeosMotion.reset(); // Resume 100%, preserving current progress
```

Rates from 0.05 to 1 are accepted. Keep Chrome's Animations panel at 100%
while using this control, so CSS animations are not slowed a second time.

The development-only API retimes owned GSAP animations and shared
`lifeos-*` CSS animations (dialogs, overlays and skeletons).
A shared presentation clock reschedules remaining exit fallbacks, retained
payload deadlines and list snapshot captures whenever speed changes. Parent
entrance timestamps use the same clock. Rate changes preserve progress without
forcing active animations to finish.

Logical close and inert state remain immediate. Reduced motion, off mode and
hidden-tab settlement still finalize outgoing presentation, including retained
parents that have no GSAP element. Backend calls, identity's 250ms deadline,
loading's 100ms visibility threshold and input/scroll cooldowns retain real time.

Visual verification also removed Search's obsolete translation/width override and applied the existing modal/search stacking tokens, so the debug view stays centered and above mobile navigation.

The control resets when the app shell unmounts or the page reloads. No setting is
stored and no product controls are added. The console API and CSS instrumentation
are absent from production bundles.

Timing regression tests: `pnpm test:motion`. Browser evidence for 10% GSAP/CSS
exits, live speed changes, slow list movement, reduced-motion cleanup and
desktop/mobile Search is in the audit trace directory's `slow-motion/` folder.

| Concern                     | Implementation                                                                                                                                                                                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Initial data                | The existing Convex subscription exposes ready/status metadata. Provider stores retain their seeds. A seed is never treated as a confirmed empty result.                                                                                                                              |
| Loading presentation        | LoadingRegion reserves fallback geometry and delays its paint. PendingRegion provides the same policy to Solid Loading boundaries. Ready content appears immediately.                                                                                                                 |
| Scope changes               | Query argument changes reset readiness. Workspace-specific presentation filters prevent an older action's temporary rows appearing in a different workspace. Cached revisits avoid a seeded empty emission.                                                                           |
| Errors and disabled queries | Errors propagate through Errored. A skipped query is disabled and ready, with no subscription. Existing auth bootstrap retains its pending, error and retry UI.                                                                                                                       |
| Optimistic creation         | Items, Areas, Tags and private Workspaces use stable presentation keys, while all server operations continue to use real IDs.                                                                                                                                                         |
| ID ordering                 | Unknown subscription records can be staged for at most 250ms while a local create acknowledgement identifies its record. Existing records remain live. Timeout releases rows and allows a canonical handoff.                                                                          |
| Dedupe and rollback         | Canonical rows win over their temporary counterpart. Existing-entity keys are preserved when an operation returns an existing ID. The current tags.create endpoint rejects duplicates, and its inline retry remains intact. Rollback releases staging and removes temporary mappings. |
| Panels                      | Inbox, Inspector and Workspace menu retain inert outgoing presentation, restore focus on logical close, cancel stale exits and retarget rapid reopen from current values. Dock occupancy changes once after the exit.                                                                 |
| Dialogs                     | Modal roots and their conditional parents remain alive through Kobalte's CSS exit. Named Kobalte primitives avoid Dialog/AlertDialog compound exports sharing a mutated Content member. Dialog and alertdialog roles remain distinct.                                                 |
| Lists                       | Route, panel and portal scopes discover explicit list owners. Each owner coalesces structural changes, remembers revealed keys and animates only bounded visible cohorts.                                                                                                             |
| Movement                    | Flip uses scale=true, prune=true and absolute=false. Only survivors with unchanged dimensions and orientation qualify. Rows are translated without animating layout width or height.                                                                                                  |
| Interaction                 | Scroll, editing, dragging, resize and hidden-tab transitions invalidate stale baselines. A second structural commit during playback settles the previous cohort. Large cohorts fall back to settled layout.                                                                           |
| Feedback and calendars      | Success notices use a short opacity reveal. Errors and focus are immediate. Explicit calendar view/date/member changes reveal one region. Clock and metadata updates do not replay it.                                                                                                |

List owners cover Areas, Inbox, Tags, Agenda groups, Search, Archive, Area detail
and children, Area calendar, Workspace menu and collaboration surfaces. Shared
collaboration rows expose domain keys, including tasks/board, people, assignments,
comments, sessions, goals, recurring items, automations and sharing previews.

Initial stagger is limited to five rows and the token's stagger cap. Local
optimistic additions enter immediately. Measurements and animations are bounded
to 30 visible targets. Scrolling never animates scrollTop. Resize and grid/list
changes skip size-changing survivor moves. Observers are scoped to mounted
surfaces and list owners, and disconnect on disposal. There is no custom ticker,
perpetual measurement loop, permanent will-change, animated grid sizing or
background-position shimmer.

Logical row removal is immediate. Survivor movement is animated, and no cloned
interactive row ghosts are introduced. Browser route snapshots, the plan's
optional phase, remain disabled. Existing in-page reveals handle new route
content, avoiding another full-outlet animation and any data wait inside a
snapshot callback. Phases 0-5 are complete.

The implementation follows GSAP's documented
[context lifecycle](<https://gsap.com/docs/v3/GSAP/gsap.context()/>),
[media lifecycle](<https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/>) and
[Flip configuration](https://gsap.com/docs/v3/Plugins/Flip/).

Validation includes the production build, formatting, Convex typecheck and all
23 clock/identity/collaboration unit tests. The build retains Vite's existing chunk-size warning (main JavaScript: 627.15 kB, 207.58 kB gzip). The browser fixture in
[tests/browser/motion-fixture.tsx](../tests/browser/motion-fixture.tsx) exercises
readiness, cached results, skip/error/disposal, focused ID handoff, bounded Flip,
500 rows, metadata silence, scroll suppression, retained dialog close, interrupted
presence, keyed payload changes and reopen, reduced motion and off mode. It has no product route or server writes.

Real UI checks use isolated anonymous sessions on the configured local development
backend. They cover Area DOM continuity with delayed acknowledgements, duplicate
Inbox captures, Inspector/Search exits, Tag creation and duplicate rejection,
Workspace DOM continuity and repeated create/select races, Area editor/calendar,
Archive confirmation cancellation, private workspace directory, Login and Search. Typed task creation, parent/child reconciliation and task completion also passed.
Successful-run test records are archived or removed.

Responsive checks cover 390, 680, 681, 768 and 1440px. Browser recordings,
screenshots, trace files, exact runner scripts and JSON results are stored under
[C:/Users/A5IN/Coding/Workspace/experiments/lifeos-refinement-audit/traces/motion/2026-12-16](C:/Users/A5IN/Coding/Workspace/experiments/lifeos-refinement-audit/traces/motion/2026-12-16).

Matched off/normal traces use Chrome 159.0.8154.59 at 1440x1000 without CPU
throttling. Both recorded runs had zero long tasks and returned to zero active
motion handles. Inspect the JSON summaries for measured frame intervals. Browser
viewport emulation does not establish physical phone/tablet performance. Signed-in,
multi-user collaboration was not exercised end to end in the browser; its shared
motion primitives and existing collaboration tests were verified.
