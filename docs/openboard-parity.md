# OpenBoard → LifeOS feature tracker

Source [OpenBoard b682b3f](https://github.com/igorsyrbu/openboard/blob/b682b3fb3e681a201c2d086066fd4e17daa4aa33/FEATURE_PARITY.md). Feature names below follow the upstream matrix across macOS, Windows and Linux. The table has 123 rows despite the 122-row introduction. See the MIT notice below.

## Product mapping

A project maps to a personal Area inside the active Workspace. Work items map to Items. Only Tasks have workflow status. Labels map to Tags. A module needs a separate grouping decision because a parent Item already has its own meaning. Shared completion remains assignment-derived. Keep mobile bottom navigation and the existing desktop rail. Native chrome and app-install features belong to a desktop host.

## Delivery order

1. Personal task board, search, inspector metadata. Entry points are [AreaDetail](../src/pages/AreaDetail.tsx), [AreaBoard](../src/pages/AreaBoard.tsx), [board helpers](../src/features/items/board.ts), [SearchPanel](../src/features/items/SearchPanel.tsx) and [ItemInspector](../src/features/items/ItemInspector.tsx). Test cases live in [area-board.test.ts](../tests/area-board.test.ts). Check create, move, cancel, reload, failed mutation rollback and keyboard/touch on populated data before calling this end-to-end verified.
2. Personal boards support custom lanes, optional Backlog, drag ordering, inline rename and grouped lists. Swimlanes remain open.
3. Add modules, pins, cycles, dependencies and blocked indicators. Check cross-workspace isolation, archived references, cycles in blockers and conflicting changes.
4. Add revision history, restore, drafts and Markdown. Restore by writing a new revision. Render untrusted notes without raw HTML. Add versioned import with dry-run, merge conflicts, export and backup recovery tests before destructive replacement.
5. Add connectors, Git associations, scoped CLI and MCP access with explicit grants, audit records, revocation and tests against a second workspace. Desktop-only integration needs a native host. Keep secrets out of browser storage and exports.

## Verification on 2026-12-19

Chrome with a fresh anonymous local Convex account passed Area creation, inline task creation, desktop drag to In Progress, compact density and status after reload, then a 390px viewport move to Done using the select and a second reload. No real-device touch or multi-user verification. After upgrading Solid, the old dev server showed a context error until Vite restarted with --force.

## Reading the checklist

Checked means a corresponding LifeOS capability is present in code. It does not imply cross-platform validation. Partial rows have a related implementation. Unchecked backlog rows need implementation or an explicit equivalence check. Each section names the target surface. Browser settings are local to this device.

## 1. Window & navigation

Target — App shell and navigation

- [ ] 1. Single main window, custom chrome — Partial — Existing rail. Keep native buttons out of web
- [ ] 2. Sidebar resize by dragging its edge — Backlog
- [ ] 3. Hide/show sidebar — Backlog
- [ ] 4. Peek sidebar from the left edge when hidden — Backlog
- [x] 5. Page frame (rounded card inset around the page) — Present
- [ ] 6. Window size/position persisted — Desktop host
- [x] 7. Launch failure screen + error surfacing — Present
- [ ] 8. One-open-at-a-time overlay rule — Partial — Dialog and inspector focus
- [ ] 9. Project dots + number-key project switching — Backlog
- [ ] 10. Swipe/wheel pager between projects — Backlog
- [ ] 11. Mouse back/forward buttons switch project — Backlog
- [ ] 12. Drag bottom-bar dots to reorder projects — Backlog

## 2. Projects

Target — Areas and Area editor

- [x] 13. Create project — Present
- [ ] 14. Suggested/derived project key while typing — Backlog
- [ ] 15. Rename project inline — Backlog
- [ ] 16. One project menu everywhere — Backlog
- [ ] 17. Manage projects (list, reorder, archive/restore, delete) — Partial — Areas and Archive
- [x] 18. Archive / restore project — Present
- [ ] 19. Delete project with confirmation — Backlog
- [ ] 20. Project Settings — Backlog
- [ ] 21. Git repository linking in GUI — Backlog
- [x] 22. Project color as its own picker — Present
- [ ] 23. Project icon picker (emoji + symbols + clear) — Partial — Icon picker
- [ ] 24. Tabs Overview/Board/Modules/Labels with shortcuts — Partial — List, board and calendar

## 3. Board, list & lanes

Target — Area board and shared tasks

- [x] 25. Kanban board with backlog-first column toggle — Present
- [ ] 26. Board cards: type/id/title/property chips — Partial — Title, tags, priority and date. ID in inspector
- [ ] 27. Priority fades to neutral gray on done items — Partial — Done priority chip
- [x] 28. Card density Comfortable/Compact — Present
- [x] 29. Click card selects; click title again renames inline — Present
- [x] 30. Drag card between lanes / reorder in lane — Present
- [ ] 31. Swimlanes None/Module/Priority/Label, collapsible — Backlog
- [ ] 32. Swimlane drag reassigns module/priority/label — Backlog
- [x] 33. Inline new-task field per lane — Present
- [x] 34. Add lane — Present
- [x] 35. Lane rename / retype (Counts As) / move / delete — Present
- [x] 36. Empty-lane hints — Present
- [x] 37. List layout grouped by lane — Present
- [ ] 38. Task context menu (card and row) — Backlog
- [ ] 39. Delete key deletes selected task, Esc deselects — Backlog
- [x] 40. Keyboard move to prev/next lane, mark done — Personal board. Alt + Left/Right or Alt + Enter
- [x] 41. Done lanes time window (7d/30d/all) — Present
- [x] 42. Done lanes collapse/hide (Expanded / Collapsed rail / Hidden) — Present

## 4. Task detail & creation

Target — Item inspector

- [ ] 43. Inspector panel with Details/History tabs — Partial — Details with expandable personal history
- [ ] 44. Expand panel to full edit sheet (⌘O) — Backlog
- [ ] 45. Title/notes autosave with dirty indicator — Backlog
- [ ] 46. Status/Type/Priority/Module editing in panel — Partial — No modules
- [x] 47. Labels editor in panel — Present
- [x] 48. Due date editing — Present
- [x] 49. Created/Completed timestamps in panel — Present
- [x] 50. New/Edit work-item sheet — Present
- [ ] 51. "Create more" (keep entering tasks) — Partial — Repeated entry in lane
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

- [x] 62. Home reachable from sidebar — Present
- [ ] 63. Home blocks: overdue, due this week, in progress, projects grid — Partial — Agenda and Areas
- [ ] 64. Overview page — Partial — Area summary
- [ ] 65. Filters Type/Priority/Labels/Module — Partial — Type in list, priority and tag on board
- [ ] 66. Filter state persistence — Partial — Per-Area board priority, tag and display choices on this device
- [ ] 67. Active module scope chip with clear — Backlog
- [ ] 68. Display menu: card fields, backlog, density, done window — Partial — Density, fields, done window
- [x] 69. Board display settings per project — Present
- [ ] 70. Modules tab: cards, progress, editor — Backlog
- [ ] 71. Archive and unarchive modules — Backlog
- [ ] 72. Module delete confirmation — Backlog
- [ ] 73. Labels tab + management (add/rename/recolor/delete) — Partial — Tags surface
- [ ] 74. Pin task/module to sidebar + reorder pins — Backlog
- [ ] 75. Foldable sidebar sections (Pinned/Modules/Labels) — Backlog
- [ ] 76. Cycles tab/page/picker/pins — Backlog

## 7. Search & command palette (⌘K / Ctrl+K)

Target — Global search

- [ ] 77. Cross-project search: projects, tasks, modules — Partial — Active Workspace only, no modules
- [ ] 78. Settings reachable from palette — Backlog
- [ ] 79. Palette command breadth — Backlog
- [x] 80. Labels as search results — Present
- [x] 81. Empty-query project switcher — Present

## 8. Links, commits, history & agent claims

Target — Item relations and activity

- [ ] 82. Internal links blocks/relates/evidence in GUI — Backlog
- [ ] 83. Blocked chip on board (unfinished blocker) — Backlog
- [ ] 84. Outside (connector) links shown on a task — Partial — Reference URL
- [ ] 85. Outside links create/disconnect in GUI — Backlog
- [ ] 86. Commit ID set/view/unlink in GUI — Backlog
- [ ] 87. Commit details (full `git show`, open on GitHub/GitNav) — Backlog
- [ ] 88. History tab per task — Partial — Personal item revisions with title and description restore
- [ ] 89. Restore a single history change in GUI — Partial — Personal item revisions with title and description restore
- [x] 90. Archive/restore task + archived-items view — Present
- [ ] 91. Delete archived task for good — Backlog
- [ ] 92. Agent chip / held-by display — Backlog
- [ ] 93. Release a held task from GUI — Backlog
- [ ] 94. Claim a task / set yourself Working or Blocked in GUI — Backlog

## 9. Settings, appearance, themes & app icon

Target — Preferences

- [ ] 95. Settings window with panes + search jump-to-setting — Partial — Workspace menu
- [ ] 96. Appearance system/light/dark + accent choice — Backlog
- [ ] 97. Global interface style (glass vs solid everywhere) — Backlog
- [ ] 98. Card glass/solid style — Backlog
- [ ] 99. Per-project theme editor (≤3 colors, Auto/Light/Dark, intensity, grain) — Backlog
- [ ] 100. Theme tint scope (window+sidebar / sidebar only / off) — Backlog
- [ ] 101. App icon picker, 10 styles × light/dark look — Desktop host
- [ ] 102. Open at launch (Home or last project) — Backlog
- [ ] 103. Settings storage — Partial — Local preferences

## 10. Import, export & backup

Target — Data portability

- [ ] 104. Export all data to JSON — Backlog
- [ ] 105. Export one project — Backlog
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
- [ ] 117. Keyboard Shortcuts help — Backlog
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
