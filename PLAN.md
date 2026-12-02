# Life OS V1 launch plan

The [V1 scope](./V1_SCOPE_REV2.md) defines product requirements. The [user flow guide](./docs/user-flows.md) covers the implemented paths to exercise before release.

## Development checkpoint

Earlier development milestones recorded browser checks for anonymous bootstrap, Workspace and Area lifecycle, Inbox capture and organization, Item nesting and movement, and optimistic rollback. The daily views, Area calendar, Tags, Search, Archive, and account access are implemented. The previous plan recorded user verification of those views.

The public landing page currently collects waitlist signups and links to the app preview after a successful signup. Account creation, username/email sign-in, and anonymous account conversion have code paths. Their end-to-end verification and the production release checks are still open.

## Accounts and public entry

- [ ] Verify that upgrading an anonymous account preserves the profile, all Workspaces, Areas, Items, and Tags.
- [ ] Add and verify the explicit import-or-discard choice when someone with anonymous data signs in to an existing account. Import should preserve the anonymous data in separate Workspaces. Discard requires confirmation.
- [ ] Expose username changes in the account UI and verify the existing cooldown and sign-in behavior after a change.
- [ ] Exercise sign-out, returning sessions, expired sessions, suspended profiles, duplicate signup details, wrong passwords, and recoverable network errors.
- [ ] Add direct Try Life OS and returning sign-in entry points to the landing page for public launch. Verify the experience on desktop and mobile.
- [ ] If signup offers to name the default Workspace, keep the field optional and keep the anonymous capture path immediate.

## Release verification

- [ ] Run the [user flows](./docs/user-flows.md) on a fresh session. Include reload and direct links to an Area, Search, and an open Item inspector.
- [ ] Verify that data and active Workspace selection follow a permanent account across two sessions. Check realtime delivery when both sessions are open.
- [ ] Exercise rejected and concurrent edits, reconnect recovery, and attempts to access data from another Workspace owner.
- [ ] Review desktop, tablet, and narrow mobile layouts. Check keyboard navigation, focus trapping and restoration, Escape, reduced motion, and touch controls.
- [ ] Check empty, loading, error, and reconnecting states, long labels, and realistic lists across common desktop and mobile browsers.

## Administration

Server helpers already enforce profile suspension and the administrator role. The seed function requires an administrator and checks ownership of the active Workspace. The app has no admin page.

- [ ] Assign the first production administrator through the Convex dashboard if admin access is needed for launch.
- [ ] If an admin surface ships, start with aggregate counts and account state. Guard administrative actions on the server, restrict seeding or reset to designated demo or development data, and audit destructive actions.

## Production checks

- [ ] Confirm Netlify uses the production Convex endpoints and the development frontend connects to its own deployment. Verify Better Auth secret and origin settings in Convex without recording secret values.
- [ ] Review schema compatibility with existing production data and confirm direct `/app/*` links resolve through Netlify's SPA fallback.
- [ ] Verify the size limits on Area and Workspace deletion and decide whether launch needs batched deletion for larger records.
- [ ] Run `pnpm run ready` and `pnpm exec tsc -p convex --noEmit`.
- [ ] Confirm the deployment succeeds, then smoke-test the deployed critical path and record any known release limitations.
