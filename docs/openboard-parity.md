# OpenBoard → LifeOS feature tracker

Source [OpenBoard b682b3f](https://github.com/igorsyrbu/openboard/blob/b682b3fb3e681a201c2d086066fd4e17daa4aa33/FEATURE_PARITY.md). Feature names below follow the upstream matrix across macOS, Windows and Linux. The table has 123 rows despite the 122-row introduction. See the MIT notice below.

## Product mapping

A project maps to a personal Area inside the active Workspace. Work items map to Items. Only Tasks have workflow status. Labels map to Tags. Parent and child Items express hierarchy. Shared completion remains assignment-derived. Keep mobile bottom navigation and the existing desktop rail. Native chrome and app-install features belong to a desktop host.

## LifeOS decisions

The upstream list is a reference. Rows marked “Excluded” describe intentional differences. Keep the fixed desktop rail and mobile bottom navigation. The Inbox chevron collapses the panel and the Inbox button reopens it. Account, Workspaces and Archive live in the avatar menu. Areas is the default view. Old Settings and Overview links return to Areas.

Reorder Areas directly with drag or the move buttons. Use Area filters and Tags to find Items, and press `?` to see shortcuts without navigating away. Personal Areas open in Table and remember the chosen view. Board shows Tasks in status lanes and other Item types in a separate section. Calendar shows scheduled Items and provides access to undated Items. Use Filter to narrow the results and View options to arrange the board.

Modules and Cycles are removed; existing deployments require the [staged data cleanup](./remove-groups-migration.md). Swimlanes group by priority or first tag. Moving the first tag preserves secondary tags. Moving a task with several tags to Untagged is rejected to avoid losing data.

Link items and reference URLs from item details. Unfinished dependencies determine the blocked indicator. Existing repository, commit and work status fields remain readable in stored records. The UI no longer edits them. Personal Area exports include archived items and exclude revision history.

## Local verification on 2026-12-24

Chrome with local Convex covered Inbox collapse and reopen, draft preservation, keyboard help, search, Area reorder and reload, Inbox drag to an Area, module scope, blocking dependencies, reference URLs, History, inspector expansion, priority drag and JSON download. The mobile check used a 390px viewport. Physical touch and multi-device behavior remain unverified.

## Verification on 2026-12-19

Chrome with a fresh anonymous local Convex account passed Area creation, inline task creation, desktop drag to In Progress, compact density and status after reload, then a 390px viewport move to Done using the select and a second reload. No real-device touch or multi-user verification. After upgrading Solid, the old dev server showed a context error until Vite restarted with --force.

## Reading the checklist

Checked means a corresponding LifeOS capability is present in code. It does not imply cross-platform validation. Partial rows have a related implementation. Backlog rows are candidates for review. Excluded rows are outside the current product scope. Each section names the target surface. Browser settings are local to this device.

## 1. Window & navigation

Target — App shell and navigation

- [ ] 1. Single main window, custom chrome — Partial — Existing rail. Keep native buttons out of web
- [ ] 2. Sidebar resize by dragging its edge — Excluded — Fixed compact desktop rail
- [ ] 3. Hide/show sidebar — Excluded — Only the Inbox panel collapses
- [ ] 4. Peek sidebar from the left edge when hidden — Excluded — Navigation remains visible
- [x] 5. Page frame (rounded card inset around the page) — Present
- [ ] 6. Window size/position persisted — Desktop host
- [x] 7. Launch failure screen + error surfacing — Present
- [ ] 8. One-open-at-a-time overlay rule — Partial — Dialog and inspector focus
- [ ] 9. Project dots + number-key project switching — Excluded — Switch Areas from Areas
- [ ] 10. Swipe/wheel pager between projects — Excluded — Keep scrolling and swipe gestures native
- [ ] 11. Mouse back/forward buttons switch project — Excluded — Keep browser history navigation
- [x] 12. Drag bottom-bar dots to reorder projects — Adapted — Reorder cards in Areas by drag or move buttons

## 2. Projects

Target — Areas and Area editor

- [x] 13. Create project — Present
- [ ] 14. Suggested/derived project key while typing — Excluded — Area names are sufficient
- [x] 15. Rename project inline — Present
- [ ] 16. One project menu everywhere — Backlog
- [x] 17. Manage projects (list, reorder, archive/restore, delete) — Present
- [x] 18. Archive / restore project — Present
- [x] 19. Delete project with confirmation — Present
- [x] 20. Project Settings — Adapted — Edit Area from its header
- [ ] 21. Git repository linking in GUI — Excluded — Use a reference URL on an item
- [x] 22. Project color as its own picker — Present
- [ ] 23. Project icon picker (emoji + symbols + clear) — Partial — Icon picker
- [ ] 24. Tabs Overview/Board/Modules/Labels with shortcuts — Partial — Table, Board and Calendar

## 3. Board, list & lanes

Target — Area board and shared tasks

- [x] 25. Kanban board with backlog-first column toggle — Present
- [x] 26. Board cards: type/id/title/property chips — Adapted — Show task title and properties on cards. Item ID is available in details
- [x] 27. Priority fades to neutral gray on done items — Present
- [x] 28. Card density Comfortable/Compact — Present
- [x] 29. Click card selects; click title again renames inline — Present
- [x] 30. Drag card between lanes / reorder in lane — Present
- [ ] 31. Swimlanes None/Module/Priority/Label, collapsible — Partial — Priority and first Tag; Modules removed
- [ ] 32. Swimlane drag reassigns module/priority/label — Partial — Priority and Tag only
- [x] 33. Inline new-task field per lane — Present
- [x] 34. Add lane — Present
- [x] 35. Lane rename / retype (Counts As) / move / delete — Present
- [x] 36. Empty-lane hints — Present
- [x] 37. List layout grouped by lane — Present
- [x] 38. Task context menu (card and row) — Present
- [ ] 39. Delete key deletes selected task, Esc deselects — Partial — Delete archives a focused personal task after confirmation, Escape clears focus
- [x] 40. Keyboard move to prev/next lane, mark done — Personal board. Alt + Left/Right or Alt + Enter
- [x] 41. Done lanes time window (7d/30d/all) — Present
- [x] 42. Done lanes collapse/hide (Expanded / Collapsed rail / Hidden) — Present

## 4. Task detail & creation

Target — Item inspector

- [x] 43. Inspector panel with Details/History tabs — Present
- [x] 44. Expand panel to full edit sheet (⌘O) — Present
- [ ] 45. Title/notes autosave with dirty indicator — Backlog
- [ ] 46. Status/Type/Priority/Module editing in panel — Partial — Module controls removed
- [x] 47. Labels editor in panel — Present
- [x] 48. Due date editing — Present
- [x] 49. Created/Completed timestamps in panel — Present
- [x] 50. New/Edit work-item sheet — Present
- [x] 51. "Create more" (keep entering tasks) — Present
- [x] 52. Copy task ID — Present
- [ ] 53. Delete task with optional confirmation — Partial — Archive first

## 5. Markdown notes editor

Target — Description editor

- [ ] 54. Live Preview: caret line raw, other lines formatted — Partial — Separate live preview
- [x] 55. Block/inline subset (headings, lists, quotes, rules, bold, italic, strike, code, links) — Present
- [x] 56. Clickable checklist toggle — Present
- [x] 57. Clickable links — Present
- [x] 58. Fenced code panel + language label + copy button — Present
- [x] 59. Syntax highlighting in fences — Present
- [x] 60. ⌘B / ⌘I wrap selection — Present
- [x] 61. Editor grows with text then scrolls — Present

## 6. Home, overview, filters, modules, labels, pins

Target — Agenda, Tags and Area detail

- [x] 62. Home reachable from sidebar — Adapted — Areas is the home screen
- [ ] 63. Home blocks: overdue, due this week, in progress, projects grid — Excluded — Areas and Agenda cover navigation and scheduled work
- [ ] 64. Overview page — Excluded — Use Areas and Agenda
- [ ] 65. Filters Type/Priority/Labels/Module — Partial — Module removed
- [ ] 66. Filter state persistence — Partial — Type, priority and tag locally
- [ ] 67. Active module scope chip with clear — Excluded — Modules removed
- [x] 68. Display menu: card fields, backlog, density, done window — Present
- [x] 69. Board display settings per project — Present
- [ ] 70. Modules tab: cards, progress, editor — Excluded — Use parent and child Items
- [ ] 71. Archive and unarchive modules — Excluded
- [ ] 72. Module delete confirmation — Excluded
- [ ] 73. Labels tab + management (add/rename/recolor/delete) — Partial — Tags surface
- [ ] 74. Pin task/module to sidebar + reorder pins — Excluded — No global pin collection
- [ ] 75. Foldable sidebar sections (Pinned/Modules/Labels) — Excluded — Keep the rail compact
- [ ] 76. Cycles tab/page/picker/pins — Excluded — Use due dates and parent-child Items

## 7. Search & command palette (⌘K / Ctrl+K)

Target — Area filters and Tags

- [ ] 77. Cross-project search: projects, tasks, modules — Excluded — Use Area filters and Tags
- [ ] 78. Settings reachable from palette — Excluded — No dedicated Settings destination
- [ ] 79. Palette command breadth — Backlog
- [ ] 80. Labels as search results — Excluded — Use Tags
- [ ] 81. Empty-query project switcher — Excluded — Use Areas

## 8. Links, commits, history & agent claims

Target — Item relations and activity

- [x] 82. Internal links blocks/relates/evidence in GUI — Present
- [x] 83. Blocked chip on board (unfinished blocker) — Present
- [ ] 84. Outside (connector) links shown on a task — Partial — Reference URL
- [ ] 85. Outside links create/disconnect in GUI — Partial — One reference URL per item
- [ ] 86. Commit ID set/view/unlink in GUI — Excluded — Use a reference URL
- [ ] 87. Commit details (full `git show`, open on GitHub/GitNav) — Excluded — Use a reference URL
- [x] 88. History tab per task — Present
- [ ] 89. Restore a single history change in GUI — Partial — Personal item revisions with title and description restore
- [x] 90. Archive/restore task + archived-items view — Present
- [x] 91. Delete archived task for good — Present
- [ ] 92. Agent chip / held-by display — Backlog
- [ ] 93. Release a held task from GUI — Backlog
- [ ] 94. Claim a task / set yourself Working or Blocked in GUI — Excluded — Blocking is derived from dependencies

## 9. Settings, appearance, themes & app icon

Target — Contextual controls and browser storage

- [ ] 95. Settings window with panes + search jump-to-setting — Excluded — Keep controls near their content
- [ ] 96. Appearance system/light/dark + accent choice — Backlog
- [ ] 97. Global interface style (glass vs solid everywhere) — Excluded — Single LifeOS surface style
- [ ] 98. Card glass/solid style — Excluded — Single card style
- [ ] 99. Per-project theme editor (≤3 colors, Auto/Light/Dark, intensity, grain) — Excluded — Area color stays in Edit Area
- [ ] 100. Theme tint scope (window+sidebar / sidebar only / off) — Excluded — Single LifeOS shell treatment
- [ ] 101. App icon picker, 10 styles × light/dark look — Desktop host
- [ ] 102. Open at launch (Home or last project) — Excluded — Open Areas at launch
- [x] 103. Settings storage — Adapted — Remember Inbox, board options and Area order in this browser

## 10. Import, export & backup

Target — Data portability

- [ ] 104. Export all data to JSON — Backlog
- [x] 105. Export one project — Present
- [ ] 106. Import with Merge / Replace All — Backlog
- [ ] 107. Import older export versions (v1–13) — Backlog
- [ ] 108. Automatic daily backup, keep newest 14, Back Up Now — Backlog
- [ ] 109. Open data file / backups folder in file manager — Desktop host

## 11. Connectors

Target — Connector service

- [ ] 110. Connector management GUI (install, fields, secrets, permissions, schedule, test, actions, log, run/stop, reset) — Backlog
- [ ] 111. Per-project connector enable + settings — Backlog
- [ ] 112. Scheduler runs while the app is open — Backlog
- [ ] 113. Attention indicator outside Settings — Backlog
- [ ] 114. Run All Connectors from menu/palette — Backlog
- [ ] 115. Connector questions (e.g. S3 Sync's Send or Discard after rejoining) — Backlog

## 12. Keyboard, menus, platform & agent entry points

Target — Keyboard and integrations

- [ ] 116. Menu bar with the full command set — Backlog
- [x] 117. Keyboard Shortcuts help — Adapted — Press `?` outside a text field for in-place desktop help
- [ ] 118. Shortcut on every menu/context action — Backlog
- [ ] 119. Live reload when CLI/agent writes externally — Partial — Convex subscriptions
- [ ] 120. CLI available from shipped install — Backlog
- [ ] 121. MCP server (`openboard mcp`) — Backlog
- [ ] 122. Sync feed `changes` / `apply` / `batch` — Backlog
- [ ] 123. Install `openboard` on PATH from inside the app — Desktop host

## Upstream notice

MIT License

Copyright (c) 2026 igorsyrbu and OpenBoard contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
