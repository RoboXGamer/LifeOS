# Life OS collaborative spaces

One account supports private Personal Workspaces and multiple shared Workspaces that users can create or join with friends, classmates, project partners, or teams. People keep managing their own lives while sharing selected commitments, encouraging each other, and working toward common goals.

## Use collaboration

Open **Collaboration** from the app sidebar. A permanent account can create a shared Workspace or accept an invitation. An owner or manager can invite another account by username, assign Tasks, and manage recurrence and automation rules. The shared dashboard has tabs for Tasks, Calendar, Sharing, Goals & routines, and Team. The existing Workspace switcher also lists joined Workspaces. For a private Workspace, Collaboration opens its goals, habits, recurrence, automation, and reminders.

**Task completion** tracks each assignee separately. An Item's inspector links directly to its shared assignments and discussion. **Sharing** lets members preview individual Tasks, an Area, or a tag before copying, linking, or moving Tasks. Personal progress totals and recent completion history have separate consent controls. **Team** includes availability, focus sessions, discussions, and shared notes. Meeting notes can create a calendar Event with linked notes. Private Item files and shared discussion attachments support files up to 64 KiB.

AI suggestions appear when a deployment operator configures `LIFE_OS_AI_URL` with an HTTPS [Chat Completions endpoint](https://developers.openai.com/api/reference/resources/chat), `LIFE_OS_AI_MODEL`, and `LIFE_OS_AI_KEY`. A member confirms one shared Task title and any context they enter. Suggestions are drafts displayed to the requester.

Run `pnpm test:collaboration` to check the Convex handlers. An isolated local Convex smoke test also covered Better Auth signup, invitations, private Workspace isolation, two-member completion, and revocation while a subscription stayed open. It exercised link revocation, habit corrections, scoped attachments, and recurring Tasks and reminders created by the scheduled functions. A separate headless Chrome check covered account conversion, Workspace creation, assigning and completing a Task, meeting notes, the calendar, and mobile width.

## Space and access model

| Space         | Data and capabilities                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Personal      | Private dashboard, tasks with priorities, deadlines and completion, calendar, notes, goals, habits, files, finances, and other personal records. |
| Collaborative | Workspace membership, shared task lists and calendar, joint projects, goals and milestones, and individual and collective progress.              |

Each Workspace has independent membership, permissions, and sharing settings. Enforce access on every Workspace operation. Membership grants access only to permitted Workspace data and explicitly shared personal data. Sharing is opt-in and revocable. Apply those rules to notifications and activity feeds so private titles, descriptions, and deadlines stay private. Keep a history of important shared changes and define what happens to ownership, assignments, and shared data when a member leaves.

## Shared tasks and calendar

Shared lists support one or more assignees. Store completion on each assignment and derive the task's overall state from its participation rule:

- **Everyone completes:** each required assignee completes their own part. If one of two members completes Advent of Code Day 1, the shared task is still pending. It completes when both finish.
- **Single assignee:** one designated member is responsible, and their completion closes the task.

Each Workspace has a day, week, and month calendar with deadlines, reminders, and recurring events. Members choose distinct colours for their assigned tasks and events. Shared entries use a common colour. For example, purple and teal identify two members, while orange identifies shared entries. Filter by member or shared activity, open the associated task from an entry, and reschedule by changing its date.

## Share personal tasks selectively

Select individual tasks, lists, or categories. Preview what will be shared, flag possible duplicates, and expose only the selected data.

| Mode               | Effect                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Copy** (default) | Creates an independent Workspace task. The private original stays unchanged.                                                                                                   |
| **Link**           | Connects private and shared records. Resolve links through a revocable grant and expose only allowed fields. Define update direction, conflict handling, and unlink behaviour. |
| **Move**           | Transfers the task from Personal Space into the Workspace.                                                                                                                     |

The proposed ownership and revocation rules are in [Design recommendations](#design-recommendations).

## Share personal progress selectively

Choose a visibility level independently for each Workspace:

| Level              | What members can see                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| **Private**        | No personal task details or totals.                                                                  |
| **Progress only**  | Total, completed, remaining, and completion percentage. Return aggregates only to Workspace members. |
| **Selected tasks** | Explicitly shared tasks or categories. Everything else stays private.                                |

Support daily, weekly, monthly, and all-time progress plus personal history. Recalculate shared totals when personal tasks change. Always show counts with the percentage, for example **15/20 completed · 5 remaining · 75%**. When the total is zero, show **No tasks added**. Keep personal progress and shared-task progress separate. The goal is voluntary accountability and encouragement.

## Dashboard and extensions

The Workspace dashboard shows members, shared-task progress, opted-in member progress, upcoming deadlines, the shared calendar, recent activity, and shared goals and milestones. Display personal progress separately from shared responsibilities.

| Possible extension         | Scope                                                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Goals and milestones       | Break goals into projects and tasks, assign responsibility, and track individual and collective progress.                                                            |
| Task discussions           | Keep comments, replies, mentions, attachments, and reference links with their task.                                                                                  |
| Notes and learning journal | Personal and shared notes, research and references, challenge solutions and explanations, questions, and lessons learned.                                            |
| Activity feed              | Record who created or completed tasks, changed deadlines, or updated projects. Keep the Workspace activity history.                                                  |
| Focus sessions             | Invite members to shared work sessions linked to tasks, with individual timers and participation status.                                                             |
| Availability               | Optional free, busy, or open-to-collaboration status to find common working times.                                                                                   |
| Further ideas              | Kanban, shared habit tracking, meeting planning and notes, retrospectives, analytics, contribution history, a shared resource library, and AI-assisted productivity. |

## Build sequence

1. **Foundation:** Keep existing Workspaces private. Add shared Workspace creation, invitations, membership, permissions, and switching.
2. **Core collaboration:** Reuse Item lists and the inspector in a shared Workspace. Add assignments and completion, then adapt the Area calendar to a shared Workspace calendar.
3. **Integration:** Start with Copy and opt-in personal progress. Add Link and Move once ownership, field visibility, and revocation rules are agreed.
4. **Team productivity:** Add goals, milestones, discussions, notes, and the activity feed.
5. **Advanced:** Explore focus sessions, availability, Kanban, retrospectives, analytics, and AI assistance.

## Pre-collaboration code audit

This records the baseline used to decide what to reuse.

| Area                           | What Life OS has today                                                                                                                                                                                                                                                                            | What collaboration needs                                                                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and Workspaces        | Better Auth, profiles, a default private Workspace, and create, switch, and archive flows. Discovery and access use `ownerId`. The active Workspace is stored on the profile. [Accounts](../convex/profiles.ts), [Workspace API](../convex/workspaces.ts), [access checks](../convex/lib/auth.ts) | Reuse identity and the switcher. Add invitations, membership, and Workspace roles. Keep the existing app-wide admin role separate. Update discovery, selection, access checks, and the fallback after losing access together.               |
| Areas and Items                | Workspace-scoped Areas and tags, Inbox, one level of child Items, an inspector, search, and archive. Item types are Task, Note, Event, Expense, and Income. [Schema](../convex/schema.ts), [Item API](../convex/items.ts), [Item UI state](../src/features/items/context.tsx)                     | Reuse Item validation and UI. Keep personal Inbox data private. Add explicit authorization for shared reads and writes, including search and archive. Copy needs destination Area and tag handling because IDs are Workspace-scoped.        |
| Completion and progress        | One Task status per Item. Today shows how many Tasks due today are currently done. The schema has `updatedAt`, which also changes on unrelated edits. [Completion mutation](../convex/items.ts), [Today](../src/pages/Today.tsx)                                                                  | Store per-assignee completion and its timestamp, derive shared Task status, and add server-side personal aggregates with explicit visibility. Historical counts need completion history.                                                    |
| Calendar                       | The Area calendar has Week, Agenda, and Month views, a selected-day panel, date prefill, and links to the Item inspector. Items store a date-only `dueDate`. [Calendar](../src/pages/AreaCalendar.tsx), [date helpers](../src/features/items/dates.ts)                                            | Reuse the calendar UI and date helpers with a Workspace-wide date query. Add member filters and colours. Timed events, recurrence, and reminders need new data and behaviour.                                                               |
| Notes, finance, and extensions | Notes and basic income and expense tracking exist as Item types. `recurring` is a default tag. [Schema](../convex/schema.ts), [defaults](../convex/profiles.ts)                                                                                                                                   | Shared notes can build on Note Items. Goals, habits, milestones, reminders, recurring occurrences, file attachments, and automation rules have no implementation in this checkout. Keep finance private in the initial collaboration scope. |

## Reference implementation from `lifeos-local`

The sibling `lifeos-local` checkout uses a local service with SQLite. Its domain rules and tests provide reference cases for the Convex app. Shared Workspaces still need server-side membership checks and scoped subscriptions. Adapt the feature rules to Convex transactions and scheduled functions.

| Feature          | Verified in `lifeos-local`                                                                                                                                                                                                                            | What to carry forward                                                                                                                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recurrence       | Calendar-based and completion-based schedules with time zones, separate occurrences, pause, skip, and snooze. Catch-up coalesces missed dates into at most one open occurrence. `src/local/recurrence.ts`, `server/migrations/0004_recurrence.sql`    | Keep the schedule separate from its occurrences. Deduplicate by schedule and date, preserve month-end behaviour, and give each shared occurrence its own assignments. Completion-based schedules should read the shared Task's derived completion. |
| Reminders        | Rules can create dated in-app Notes, including inactivity reminders. `src/local/automations.ts`                                                                                                                                                       | Start with an in-app reminder attached to an authorized Workspace record. Per-member delivery and notification channels need their own design.                                                                                                     |
| Goals and habits | Habits track repeatable targets. Goals track measurable outcomes. One activity can contribute once to a habit and compatible goals. Corrections and voids retain history. `src/local/habits.ts`, `server/migrations/0010_habits.sql`                  | Reuse the activity and revision model for measurable shared goals after defining who can submit, correct, and see each contribution. Keep activity progress independent of Task completion.                                                        |
| Automations      | Durable rules support schedule, Item, and goal or habit triggers. Run history records retries and outcomes. Source IDs deduplicate effects, and automation writes suppress recursive triggers. `src/local/automations.ts`, `src/local/item-events.ts` | Carry over durable events, deduplication, and run history. Define which members may enable a rule and recheck its permissions before applying delayed actions.                                                                                     |

Reference baseline `main` at `8ed0bdf` passed type-checking and all 12 isolated productivity/domain suites through `pnpm check:fast`. Desktop save flows and multi-user behaviour are outside that verification.

## Design recommendations

These rules guide the collaboration implementation.

- **Access:** Start shared Workspaces as a separate, explicit creation flow and keep every existing Workspace private. Use permanent accounts for invitations and membership. Authorize live queries and mutations against current membership and role, including direct Item links, search, calendar, tags, and Archive. Keep archive and deletion controls owner-only at first.
- **Completion:** A shared Task is done when all its required assignments are complete. Single-assignee mode uses one required assignment. A pending assignment from a departing member needs reassignment or an explicit waiver. Losing the last assignee leaves the Task unassigned. Preserve completed assignments as history. Reassignments start pending, and a completed Task stays closed until someone explicitly reopens it. When recurrence is added, each occurrence gets independent assignments and completion.
- **Progress:** Start with active Task Items in one private Workspace the member chooses. For day, week, and month, count Tasks whose due date falls in the period, using the shared Workspace's configured time zone to choose calendar boundaries. Count undated Tasks only in all-time totals. Compute counts on the server against the selected scope. Label the result as Tasks due in the period and currently done. Actual completion history needs timestamped status changes. Make aggregate sharing a separate opt-in, so someone can share selected tasks with or without totals.
- **Ownership and revocation:** Copy and Move produce Workspace-owned records. Preview the destination fields, included children, and ownership before confirming either action. Map selected Areas and tags to the destination and keep personal references out of shared records. Keep Link one-way at first, from the personal source to an allowlisted Workspace view. Revoking a Link or progress grant removes the shared view, with history retaining only an entry that sharing ended. When a member leaves, revoke their Workspace access and personal grants, keep Workspace-owned Tasks and activity history, and flag pending assignments for review. Require the owner to transfer ownership before leaving.

**Acceptance scenario:** Create a shared Workspace, invite a second member, and assign one Task to both. Each member completes their own part. Remove a member while their Workspace subscription is open. The subscription clears, direct reads and writes lose access, and the separate private Workspace stays private throughout.
