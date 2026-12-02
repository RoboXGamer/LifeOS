LifeOS Local — Collaborative Space

Final Product Concept & Feature Requirements

1. Overall Vision

LifeOS should have two distinct environments within a single user account:

A. Personal Space

- Personal dashboard.
- Private to-do lists.
- Personal calendar.
- Notes, goals and habits.
- Personal files and other individual information.

B. Collaborative Space

- Create or join multiple workspaces.
- Collaborate with friends, classmates, project partners or teams.
- Shared calendars and to-do lists.
- Joint projects, goals and milestones.
- Individual and collective progress tracking.

Core principle: Your account is yours. Your workspace is shared only by choice.

Personal and collaborative information must remain separate unless the user explicitly chooses to share it.

---

2. Shared Calendar

Every collaborative workspace should have a shared calendar.

Requirements:

- Each member gets a distinct, customisable colour.
- Individual tasks and events appear in their assigned member's colour.
- Shared tasks and events have a separate common colour.
- Daily, weekly and monthly calendar views.
- Deadlines, reminders and recurring events.
- Filter events by individual members or shared activities.
- Clicking a calendar entry opens its associated task.
- Tasks can be rescheduled by changing their dates.

Example:

- Purple: Member 1.
- Teal: Member 2.
- Orange: Shared tasks/events.

The calendar should make it easy to understand who is doing what and when.

---

3. Personal and Shared To-do Lists

There should be two distinct types of to-do lists.

A. Personal To-do List

- Private to the individual.
- Personal tasks, deadlines and priorities.
- Individual completion tracking.
- Not visible to workspace members unless explicitly shared.

B. Shared To-do List

- Accessible to workspace members according to permissions.
- Tasks can be assigned to one or multiple members.
- Each member has an independent completion status.
- Overall completion is calculated automatically.

Important functionality: Independent task completion

Example:

Shared task: Complete Advent of Code — Day 1.

Member| Completion
Member 1| Completed
Member 2| Pending

If Member 1 completes the task, only their individual status changes. The shared task remains pending until Member 2 also completes it.

Once all required participants complete their portions, the shared task automatically becomes completed.

Support two participation modes:

- Everyone must complete the task individually.
- Only one assigned member is responsible for completing it.

---

4. Personal Task Sharing and Transfer

Users should be able to bring selected tasks from their Personal Space into a Collaborative Space.

Provide three options:

1. Copy

- Create an independent copy in the collaborative workspace.
- The original personal task remains unchanged and private.

2. Link

- Connect a personal task to a shared task.
- Define which fields are shared and how updates are handled.

3. Move

- Transfer the task from Personal Space into the Collaborative Space.

Additional requirements:

- Select individual tasks or entire lists/categories.
- Preview tasks before importing.
- Detect possible duplicates.
- Allow users to unlink or revoke sharing.
- Never expose the entire personal list automatically.

Copy should be the default option.

---

5. Personal Progress Sharing

This is an important feature of the collaborative environment.

A user should be able to share their personal task completion statistics without revealing the actual tasks.

Example:

Member 1:

- Total personal tasks: 20.
- Completed: 15.
- Remaining: 5.
- Completion percentage: 75%.

Other workspace members can see the progress summary without seeing task names, descriptions or private deadlines.

Provide three visibility settings:

Level 1 — Completely Private

- No personal task information or statistics are visible.

Level 2 — Progress Only

- Share total tasks.
- Completed tasks.
- Remaining tasks.
- Completion percentage.

Level 3 — Selected Task Sharing

- Choose specific tasks or categories to share.
- Everything else remains private.

Additional requirements:

- Independent privacy settings for each workspace.
- Daily, weekly, monthly and all-time progress.
- Personal progress history.
- Automatically update shared statistics when personal tasks change.
- Always show completed/total alongside percentages.
- Display "No tasks added" instead of 0% when the list is empty.

Personal task progress and shared task progress must remain separate.

The principle: Share progress, not necessarily the underlying tasks.

---

6. Collaborative Workspace Dashboard

Every workspace should have a central dashboard showing:

- Workspace members.
- Shared task progress.
- Individual member progress, if voluntarily shared.
- Upcoming deadlines.
- Shared calendar overview.
- Recent workspace activity.
- Shared goals and milestones.

The dashboard should clearly distinguish personal progress from shared responsibilities.

---

7. Additional Collaboration Features

These are proposed extensions that can be introduced gradually.

A. Shared Goals and Milestones

- Create larger goals.
- Divide goals into projects and smaller tasks.
- Assign responsibilities.
- Track individual and collective progress.

B. Task Discussions

- Comments and replies on individual tasks.
- Mentions.
- Attachments and reference links.
- Keep discussions associated with their relevant tasks.

C. Shared Notes and Learning Journal

- Personal and shared notes.
- Research material and useful references.
- Challenge solutions and explanations.
- Questions and lessons learned.

D. Activity Feed

- Who created a task.
- Who completed it.
- Who changed a deadline.
- Who updated a project.
- Shared workspace activity history.

E. Focus Sessions

- Create shared working sessions.
- Invite workspace members.
- Associate sessions with tasks.
- Individual focus timers and participation status.

F. Availability Sharing

- Optional availability sharing.
- Free, busy or available-for-collaboration status.
- Help members find suitable working times.

G. Future Extensions

- Kanban boards.
- Shared habit trackers.
- Meeting planner and notes.
- Project retrospectives.
- Contribution history.
- Shared resource library.
- Workspace templates.

---

8. Privacy and Security Requirements

Privacy must be fundamental to the product.

- Personal tasks, notes, financial information and calendars remain private by default.
- Joining a workspace must not expose a user's Personal Space.
- Only explicitly shared information is accessible to other members.
- Permissions must be enforced for every workspace operation.
- Each workspace has independent membership and access controls.
- Users can revoke access to shared information.
- Private task details must not leak through notifications or activity feeds.
- Define ownership and data handling when a member leaves.
- Maintain an activity history for important shared changes.
- Progress sharing must always be optional.

Collaboration should create mutual accountability, not surveillance or pressure.

---

9. Development Priorities

Phase 1 — Foundation

- Separate Personal and Collaborative environments.
- Workspace creation and membership.
- Privacy controls and permissions.

Phase 2 — Core Collaboration

- Shared calendar with member-specific colours.
- Personal and shared to-do lists.
- Independent completion tracking.
- Automatic shared-task completion.

Phase 3 — Personal and Shared Integration

- Copy, move and link tasks.
- Selective task sharing.
- Personal progress sharing.
- Workspace-specific visibility settings.

Phase 4 — Team Productivity

- Shared goals and milestones.
- Comments and discussions.
- Shared notes.
- Activity feed.

Phase 5 — Advanced Features

- Focus sessions.
- Availability sharing.
- Kanban boards.
- Retrospectives and analytics.
- AI-assisted productivity features.

---

10. Existing LifeOS Functionality to Reuse

LifeOS already has foundations for:

- Local task management.
- Workspaces and organisational areas.
- Calendar and events.
- Notes and financial records.
- Goals and habits.
- Recurring tasks and reminders.
- Templates and JSON import/export.
- Automation rules.

These existing capabilities should be reused wherever appropriate rather than unnecessarily rebuilding them.

However, local workspaces should not be mistaken for multi-user collaborative workspaces. Membership, permissions, shared data and individual completion tracking still require development.

---

Final Product Philosophy

LifeOS should allow two or more independent individuals to manage their own lives while selectively bringing their tasks, goals and progress into a common collaborative environment.

It should combine:

1. Individual productivity — Manage your own responsibilities.
2. Mutual accountability — Share progress and encourage each other.
3. Collective achievement — Work towards common goals.

The goal is not simply to create another shared to-do application. It is to create a productivity environment where people can work independently and collaboratively without compromising their personal privacy.