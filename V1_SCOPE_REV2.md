# Life OS V1 scope

This is the authoritative V1 scope. See the [vision](./VISION.md) for the
product goal, the [user flow guide](./docs/user-flows.md) for current behavior,
and the [launch plan](./PLAN.md) for remaining work.

## Product promise

Life OS is a personal balance system. It helps a person capture thoughts
immediately, organize the important parts of life, and notice what is being
unintentionally neglected.

The V1 test is:

> Can a person stop using a self-chat for personal capture and reliably find,
> organize, act on, and preserve that information in Life OS?

## Launch shape

- Public product for real users.
- Client-rendered Solid 2 SPA.
- Convex provides cloud persistence, realtime updates, and authorization.
- Netlify hosts the production frontend.
- Desktop web and mobile web receive equal UX attention.
- Installable/offline PWA behavior is deferred until after the core V1 launch.
- Visitors can enter the app without signing up. New sessions receive a
  cloud-backed anonymous identity automatically.

## Identity and account lifecycle

Every visitor entering `/app` receives a Better Auth anonymous account if no
session exists. A Life OS profile and default Workspace are created
idempotently for that identity. Anonymous use is cloud-backed; Life OS does not
maintain a second local-storage database.

The frontend uses Better Auth's framework-agnostic vanilla JavaScript client.
It does not use Better Auth's Solid integration because that integration is not
assumed to support this project's Solid 2 beta runtime. Life OS owns a small
internal adapter that exposes session and token state through locally verified
Solid 2 primitives.

After meaningful use, the product gently asks the person to make the account
permanent. Signup requires:

- globally unique lowercase username;
- email address;
- password.

Users can sign in with username or email. V1 exposes only `username`; it does
not ask for a separate display name. If Better Auth internally requires a name,
the username may be mirrored into that field without creating a separate Life
OS concept.

Usernames are case-insensitive and validated. Convex provides a username-change
mutation with a seven-day cooldown. Account controls for changing the username
are tracked in the [launch plan](./PLAN.md#accounts-and-public-entry).

Upgrading the current anonymous identity must preserve its profile,
Workspaces, Areas, Items, and Tags. The launch requirement for signing in to an
existing permanent account is an explicit choice to import anonymous data in
separate Workspaces or confirm its deletion. The current sign-in UI describes
preserving the anonymous Workspace separately. The explicit choice and account
verification are tracked in the [launch plan](./PLAN.md#accounts-and-public-entry).

Profiles have a `user` or `admin` role. The first administrator is bootstrapped
manually once through the Convex dashboard after creating an account; no
first-admin environment variable is required.

## Workspaces

A user can own up to 100 Workspaces. Each Workspace has one direct owner.
Collaboration, invitations, shared ownership, and membership roles are outside V1.

Every new anonymous or permanent profile always receives a default Workspace,
so application queries never depend on an absent Workspace. The user can rename
it and create, switch, archive, restore, or permanently delete other Workspaces
according to guarded lifecycle rules.

The active Workspace is selected through a compact switcher attached to the
avatar at the bottom of the existing sidebar.

## Areas

Areas represent important parts of life. Each Workspace supports up to 100 Areas.

An Area stores its name, description, icon, and color. Icon and color are domain
data because they are user choices that identify the Area and must synchronize
across devices.

Areas support create, read, update, archive, restore, and permanent deletion.
Archiving an Area does not rewrite each Item's individual archive state. Active
queries hide every Item belonging to an archived Area. Restoring the Area
therefore restores its exact previous combination of active and archived Items.

Personal Areas offer Table, Board and Calendar views of the same Items.
Table is the default for a new Area. The browser remembers each Area’s last
view. Task lanes remain configurable per Area. Notes, Events,
Expenses, and Income appear on the same board without acquiring Task statuses.
Parent and child Items remain visible across lanes. Modules and Cycles are not
V1 concepts. Existing deployments require the staged cleanup in
[the migration guide](./docs/remove-groups-migration.md).

Permanent deletion is available only from Archive. Deleting an Area permanently
deletes its Items and Item-tag relationships. The confirmation displays the
affected count and requires typing the Area name.

## Items

Everything captured or stored is an Item. V1 has five fixed types:

| Type    | Purpose                       |
| ------- | ----------------------------- |
| Task    | Something to do               |
| Note    | Something to remember         |
| Event   | Something happening at a time |
| Expense | Money going out               |
| Income  | Money coming in               |

A newly captured Inbox Item may have no type. Before an Item leaves Inbox for an
Area, it must have a type.

Tasks may have `Todo`, `In Progress`, or `Done` status. Expenses use `Planned`
or `Spent`; Income uses `Expected` or `Received`. Only Expenses and Income have
amount and financial-state fields. Items may also have a due date,
priority, description, tags, and a single-level parent. Priority runs from `1`
(highest) to `3` and can be left unset.

## Inbox

Inbox is a global panel available on every `/app` page through the navigation
button.

Quick capture requires only a title and creates an Item with `areaId: null` and
no required type. The panel lists active top-level Items with no Area.
Existing typed Items can be moved back to Inbox without losing their type or
other metadata.

The panel supports opening and organizing Items without losing the current page
context. Assigning a valid Area requires a type and removes the Item from Inbox
reactively.

## Parent and child rules

Items support one child level only:

- parent and child may have different Item types;
- an attached child always shares its parent's Workspace and location;
- moving a parent between Areas moves all children;
- moving a parent to Inbox moves all children to Inbox;
- moving one child independently to Inbox detaches it by clearing `parentId`;
- moving a parent to another Area preserves child metadata;
- a child cannot itself be a parent;
- archive, restore, and permanent deletion operate consistently over the
  parent family.

## Tags

Tags are normalized Workspace entities, not embedded Item string arrays.

```text
tags
├── workspaceId
├── name
├── normalizedName
└── createdAt

itemTags
├── workspaceId
├── itemId
├── tagId
└── createdAt
```

Names are unique case-insensitively within a Workspace. This model supports
renaming, counts, browsing, and indexed lookup. New Workspaces start with seven
default tags: `urgent`, `waiting`, `recurring`, `idea`, `reference`, `client`,
and `order`. The `recurring` tag is a label.

## Application routes and surfaces

The public waitlist is at `/`. The app supports anonymous and permanent
accounts under `/app`, which redirects to `/app/areas`.

- `/app/areas`
- `/app/areas/:areaId`
- `/app/areas/:areaId/calendar`
- `/app/agenda`
- `/app/tags`
- `/app/archive`
- `/app/login`, with account access from the sidebar avatar menu

The sidebar avatar menu holds account and Workspace controls. Preserve the
current sidebar navigation and visual direction when changing these surfaces.

## Route-aware Item inspector

Every Item view uses one context-preserving inspector.

```text
/app/areas/<areaId>?item=<itemId>&mode=view
/app/areas/<areaId>?item=<itemId>&mode=edit
/app/today?mode=create&date=2026-12-02
```

At 1060px and wider, Inbox and the inspector dock on opposite sides of the
workspace. The inspector arrow collapses and reopens it without losing edits.
Expand opens a larger dialog. Below 1060px the inspector opens as a sheet,
using the full width on small screens. Closing or using browser Back restores
the underlying page. The same inspector handles view, create, edit, archived,
and child creation states.

## Required views

- **Areas:** active Areas and Area detail.
- **Area calendar:** dated Items in one Area.
- **Agenda:** dated Items grouped by date, including overdue open Tasks.
- **Retrieval:** filter Items within an Area, browse by Tag, or use Agenda and
  the Area calendar for dated Items. Unorganized Items remain in Inbox.
- **Tags:** Workspace tags and Items associated with a selected tag.
- **Archive:** archived Items, Areas, and Workspaces, with restore and guarded
  permanent deletion.
- **Account and Workspaces:** the avatar menu and `/app/login` provide access to
  account and Workspace essentials.

## Optimistic and realtime behavior

Convex subscriptions are authoritative. Solid 2 actions and optimistic stores
provide immediate feedback for common edits. Use one optimistic layer per
mutation and report failures inline as the UI reconciles with Convex.

## Archive and deletion

Archive is the normal removal action. Permanent deletion exists only in Archive:

- the confirmation shows affected counts and requires typing the Item title,
  Area name, or Workspace name;
- deleting a parent Item includes its children;
- server mutations re-check ownership, archived state, and dependencies;
- deletion runs in one transaction within size limits. Oversized Areas and
  Workspaces receive an error. The [launch plan](./PLAN.md#production-checks)
  tracks whether launch needs a batched deletion path.

## Administration

An admin surface is planned as the last milestone before launch if core product
quality permits. Server authorization is mandatory before any admin UI.

Recommended initial capabilities:

- operational overview and aggregate counts;
- inspect profile/account state without casually exposing private Item content;
- manage user suspension;
- promote or demote administrators;
- seed/reset only explicitly selected development or demo Workspaces;
- audit destructive administrative actions.

Admin scope may be reduced for launch, but ordinary users must never gain access
to seed, reset, or administrative functions.

## Explicit non-goals

- collaboration and Workspace invitations;
- multiple owners or Workspace membership roles;
- AI assistant;
- recurring-task automation;
- dependency graphs;
- grandchildren or unlimited nesting;
- custom databases and custom workflows;
- time tracking;
- inventory, CRM, or finance reporting;
- external calendar synchronization;
- reusable templates, custom status sets, and general dashboard analytics;
- cross-Item relationships beyond the parent and child model;
- offline-first data mutation;
- SSR;
- automated test infrastructure for the initial MVP;
- CI or GitHub Actions for the initial MVP.

## Definition of V1 success

A first-time visitor can enter immediately, receive a safe anonymous identity
and default Workspace, capture an Item, organize it into an Area, enrich and
complete it, retrieve it through the relevant views, archive and restore it,
switch Workspaces, and later create a permanent account without losing data.
The same data is available from another device after permanent sign-in.
