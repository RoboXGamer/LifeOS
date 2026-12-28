# Life OS design system refactor

**Implementation update · 28 December 2026**

## Two-phase rollout

| Phase | Shared ownership | Product result |
| --- | --- | --- |
| 1. Components and gallery | [Button and IconButton](../src/components/ui/Button.tsx), [Field](../src/components/ui/Field.tsx), [Notice](../src/components/ui/Notice.tsx), [ActionMenu](../src/components/ui/ActionMenu.tsx) and [tokens](../src/tokens.css) | Focus rings, disabled and busy states, typography, control sizes and validation come from the same primitives. [AreaCard](../src/features/AreaCard.tsx), [InboxCapture](../src/features/items/InboxCapture.tsx) and [TaskCompletion](../src/features/items/TaskCompletion.tsx) are used directly in the gallery. |
| 2. Product workflows | [Area Detail](../src/pages/AreaDetail.tsx), [Area controls](../src/pages/AreaControls.tsx), [ItemTable](../src/features/items/ItemTable.tsx), [ItemEditor](../src/features/items/ItemEditor.tsx) and [Agenda](../src/pages/Agenda.tsx) | Personal Areas have three peer views and a single creation action. The editor uses one form with production and local data adapters. Date queries and optimistic rows respect the displayed week. Task completion and assignment semantics are shared. |

The original measurements and proposed contracts below are the December 27 audit baseline. The [verification section](#6-delivery-and-verification) distinguishes automated coverage from manual and remaining work.

Keep the purple identity, dark ink, folder artwork, quiet lane backgrounds, quick capture, and detailed task table. Give every recurring control one owner. Make it possible to tell what opens a page, changes a view, performs an action, or reports status before clicking.

[Evidence](#1-what-the-gallery-shows) · [Visual foundations](#2-visual-foundations) · [Components](#3-component-contracts) · [Area example](#4-the-first-product-migration) · [Gallery](#5-rebuild-the-gallery-around-production) · [Delivery](#6-delivery-and-verification)

[Component consolidation and library choices](#consolidate-the-components-before-adding-variants) · [Inbox and inspector fix](#separate-fix--the-right-inspector-is-a-mirrored-inbox) · [Page-by-page audit](ux-intent-audit.md)

## Consolidate the components before adding variants

**The first consolidation is implemented.** Inbox and the item inspector now share [SidePanel](../src/components/ui/SidePanel.tsx) and [one stylesheet](../src/components/ui/SidePanel.css). The inventory below tracks the original sources of duplication. The gallery evidence below records the original behavior before the panel and toolbar changes.

### Why the UI diverged

An action acquires styling in [the global type rules](../src/index.css), [the shared button](../src/components/ui/ui.css), an ancestor selector on a page and sometimes a second implementation in the gallery. Previously, `.area-detail-actions button` overrode the primary fill and text while leaving the button shadow behind. The resulting white New Item with a purple glow was the combination of two unrelated style owners. This pass removes that override, uses shared buttons in the Area header and retires the glow. View switching now has a separate group and Area management lives in the overflow menu.

The same duplication changes behavior. Tags, Area actions and the gallery share the same Kobalte dropdown. Workspace management and Area options use Kobalte popovers so form fields remain interactive and Escape restores focus.

**Rule for a refactor PR** · Identify the duplicated code it deletes. A new wrapper that leaves its old markup, keyboard logic and style overrides in place increases the maintenance burden. Count independent implementations, state machines and CSS owners before comparing line counts.

### Separate fix · the right inspector is a mirrored Inbox

The reported desktop overlap came from a fixed inspector positioned above a three-column layout. An unused fourth slot targeted an Area edit dialog that now uses a separate modal. The old test even asserted that opening the inspector must leave the board width unchanged.

| Responsibility | Single owner after this change |
| --- | --- |
| Space | [App shell](../src/App.css) lays out rail, Inbox, flexible main and inspector. Both dock slots reserve their actual width. The stale Area dialog host and unused inspector presence signal are gone. |
| Slide and handle | [SidePanel](../src/components/ui/SidePanel.tsx) owns the edge, chevron, toggle name, visibility, inactive content and modal Tab boundaries. Both sides animate a clipped slot with the existing panel duration and movement curve. The form inside stays full width. |
| Inbox | [InboxPanel](../src/features/items/InboxPanel.tsx) owns capture, drag state, private destination and the preference to reopen from the rail. Its existing form and draft stay mounted. |
| Inspector | [ItemInspector](../src/features/items/ItemInspector.tsx) owns item identity, validation, edit state and dirty dismissal. The edge arrow folds to a 36px strip without navigating, saving or discarding. Reopen returns to the same fields. Selecting the current item again also reveals it. The header close action retains its existing dismissal behavior. |
| Responsive behavior | Inbox docks from 681px. The right inspector docks from 1060px. Below that threshold it uses a sheet. Explicit expansion remains a centered dialog. The narrow form uses its own available width to choose one or two field columns. |
| Regression proof | [Desktop and narrow checks](../tests/product-polish.mjs) exercise both edges, a dirty create and edit, repeated activation, expansion, docking, and available main width. Measurements during the slide check overlap and form width. |

Keep the route, local draft and presentation state distinct. A user can tuck away an unsaved edit to read another column. Only actual navigation or dismissal should ask to discard it. A left capture and a right editor have different workflows, so they share the frame and its behavior while retaining independent content.

![Inbox, all three board lanes and the edit inspector visible together at 1440px](design-system-evidence/16-edit-docked.png)

**Verified in Chrome** · During the 1440px open, collapse and reopen run, the form stayed 374px wide and the main pane kept an 8px gap to the dock slot across 71 sampled frames. The [folded state](design-system-evidence/17-inspector-folded.png) leaves a single reopen arrow. The production form and the interactive gallery now use [ItemFormLayout](../src/features/items/ItemFormLayout.tsx) for scrolling fields and a persistent footer. The [320px capture](design-system-evidence/18-create-320.png) shows both actions within the viewport. This is viewport testing, with physical phone keyboard behavior still to check.

### What to merge and what to delete

| Current duplication | Target owner | Delete when the replacement passes |
| --- | --- | --- |
| [Tags](../src/pages/Tags.tsx) overflow, [Area](../src/pages/AreaDetail.tsx) row popover, [gallery](../src/dev/GalleryExpansion.tsx) menu | One `ActionMenu` using the installed Kobalte dropdown menu. Use a context-menu trigger for right-click and a visible overflow button for keyboard and touch. Both consume the same command definitions. | Local viewport math, duplicate item lists, document listeners, keyboard loops and the example-only menu. Verify focus return to the invoking row, including after a row disappears. |
| [Workspace menu](../src/features/workspaces/WorkspaceMenu.tsx), filters and view preferences | One anchored popover for interactive content. Reuse [Modal](../src/components/ui/Dialog.tsx) for blocking tasks and destructive confirmations. | Backdrop buttons, duplicated dismissal and focus plumbing. Do not put rename forms inside command menus. |
| [Item row](../src/features/items/ItemRow.tsx), [table row](../src/features/items/ItemTable.tsx), [Agenda card](../src/pages/Agenda.tsx), [Board](../src/pages/AreaBoard.tsx) | Share completion/assignment action, status, priority, due date and tag renderers. Feed these with the same [item formatting functions](../src/features/items/types.ts). Let each layout own placement. | Four separate interpretations of done, due, overdue, shared and archived. Keep genuine table columns, list reading order and drag handles in their layouts. Avoid a single component with a switch for every route. |
| Areas and Tags inline entry, Inbox and lane capture | Keep [createInlineCreate](../src/components/ui/useInlineCreate.ts) for open/edit/commit fields and [failed capture queues](../src/components/ui/failedCaptures.tsx) for repeat entry. Share the visible capture control and keyboard policy where timing matches. | Repeated plus/input markup and per-screen key handling. Preserve immediate repeated entry, IME composition and separate workspace retries. Do not serialize rapid capture behind a single pending submit. |
| [Inspector](../src/features/items/ItemInspector.tsx) modes and [gallery form copies](../src/dev/GalleryFlows.tsx) | Extract an item form, read-only details and an action footer from the existing feature. Use a production adapter for route and data, a local adapter for examples. Both pass the same typed values and callbacks. | Duplicated field visibility, local mock inspector layouts, fake metadata icons and gallery-only width rules. Verify Task, Note, Event, Income, Expense and unsorted fields in each actual container. |
| [Areas](../src/pages/Areas.tsx), [Inbox](../src/features/items/InboxPanel.tsx), [gallery feature states](../src/dev/GalleryFeatureStates.tsx) | Export actual presentational AreaCard and InboxCapture components from their feature folders. The examples supply local data and inert navigation where appropriate. | Gray overlay buttons, missing plus markup, copied hover/focus CSS. Require the same accessible element type and visible content in product and gallery. |
| [Collaboration feedback](../src/features/collaboration/ui.tsx), form errors and page notices | Render through [Notice](../src/components/ui/Notice.tsx) and [Field](../src/components/ui/Field.tsx). Keep mutation and error mapping inside the feature. | Separate generic success/error markup and duplicated palette values. Announce each failure once, keep field errors attached to their inputs. |

### Library and code structure decisions

Use the tools already installed in [package.json](../package.json). No dependency was added for the panel change. The following library adoptions are proposals unless identified as already in use.

- **Solid 2 and native HTML** own composition, forms, links, fixed choice selects and the responsive grid. Use real buttons and links. Keep prop types narrow and let native elements supply basic keyboard behavior.
- **Kobalte** already supplies Dialog and AlertDialog. Pilot its dropdown-menu and context-menu on Tags and one Area row. Use popover for forms, tooltip for icon hints, tabs for local panels and combobox where search is genuinely useful. Verify the installed Solid 2 build, portal layering, keyboard navigation and bundle impact in that pilot before replacing other menus. Do not create a wrapper per library export.
- **CSS and the existing GSAP engine** have different jobs. A reversible width or translate transition belongs to the shared panel. Use GSAP Flip for actual row movement and the existing retained lifecycle for exits. Never drive the same slide from CSS and an independent JS tween.
- **Existing icon sprite and [Icon](../src/Icon.tsx)** own geometry. Remove text glyphs that imitate icons. Keep one accessible label on the control.
- **Keep the existing gallery and browser tests** while migrating renderers. A new catalog tool would still display the wrong examples if the markup were duplicated. Evaluate an additional package only against a reproduced gap, its Solid 2 compatibility, the code it replaces and its shipped cost.

| Location | Allowed responsibilities |
| --- | --- |
| `src/components/ui/` | Reusable visual elements and behavior with no feature queries or workspace knowledge. Keep component, styles and tests close together. |
| `src/features/<domain>/` | Domain renderers and one adapter for data, routing and mutations. Extract the renderer before adding a second consumer. |
| `src/pages/` | Compose patterns, pick a view, read route state and set layout constraints. Remove nested selectors that repaint shared controls. |
| `src/dev/` | Fixture values, scenarios, comparison frames and reset actions. Import production renderers. Never fork production behavior to make a grid look complete. |

**Order after the panel fix** · Migrate the two broken gallery families, then command menus, shared item actions, inspector forms and collaboration feedback. For each slice, migrate two real callers, remove the legacy branches, run keyboard and narrow checks, and compare the rendered states. Stop extracting when the only commonality is a similar appearance.

## 1. What the gallery shows

I opened the local [component gallery](http://localhost:5173/dev/components), inspected its DOM and computed styles, used Tab to test real focus, and checked the application source for each suspected mismatch. Screenshots are from this pass at 1402, 1100 and 320 CSS px. The PNGs reflect the browser's pixel scale. All dimensions below are CSS pixels.

**How to read the findings** · P0 means a comparison actively misleads or a critical interaction loses its cue. P1 means a repeated usability or consistency problem. P2 means friction in the review tool. “Gallery” limits a finding to the example. “Shared” identifies a real component or rule. “Source” identifies a code path that needs a product-level interaction test.

### 1.1 Can we trust a state comparison?

![The gallery's primary and secondary state rows show purple focus rings and selected actions](design-system-evidence/02-states.png)

![Actual Tab focus on the first primary shows a white outline on a white sample panel](design-system-evidence/10-focus.png)

| Step and evidence | Finding and impact | Change and acceptance check |
| --- | --- | --- |
| 1 · [Open primitives](design-system-evidence/01-overview.png) · P1 shared | Field label **9.92px**, field text **12.48px**, primary label **12px**. A title error appears past two unrelated fields. Disabled primary keeps the purple glow and reports a wait cursor. A reader has to infer which field failed and whether to wait. | Use the type and state rules below. Pair Title with its own error, reserve busy feedback for operations in flight. Check empty, invalid, disabled and saving side by side. |
| 2 · [Compare Action](design-system-evidence/02-states.png) and [press Tab](design-system-evidence/10-focus.png) · P0 shared + gallery | The simulation paints a 3px translucent purple ring. The actual shared button matches `:focus-visible`, but inherits a white `currentColor` outline over a white card. Pressed also invents a 1px translation and brightness change. “Selected” repeats a one-shot action. | Use one focus treatment with an explicit outer color. Generate the pinned and real styles from the same rule. Tab must reproduce the pinned ring on white, muted and selected backgrounds. Remove selection semantics from one-shot commands. |
| 3 · [Compare navigation](design-system-evidence/08-nav.png) and [inspect the shell](design-system-evidence/04-shell.png) · P1 shared + gallery | A single grid icon floats in a mostly empty switch. The navigation sample draws a complete outline in isolation. The actual rail scrolls and can clip an **outside** outline at its edges, consistent with the supplied Inbox crop. The crop alone cannot establish the trigger. | Mount the real first, middle and last buttons with their scroll parent. Give the scroller ring clearance or use an inset ring. Verify keyboard focus, route selection and Inbox expansion independently, including the horizontal rail. A ring must form one uninterrupted shape. |

Sources · [Shared controls](../src/components/ui/ui.css#L3) · [global focus](../src/index.css#L138) · [rail](../src/App.css#L61) · [simulated states](../src/dev/gallery.css#L159) · [comparison markup](../src/dev/GalleryExpansion.tsx#L50).

### 1.2 Are we judging the same UI the user sees?

![Opaque native buttons cover the Area title and artwork across the comparison row](design-system-evidence/07-area.png)

| Step and evidence | Finding and impact | Change and acceptance check |
| --- | --- | --- |
| 4 · [Area card](design-system-evidence/07-area.png) · P0 gallery | The sample places an empty native button over the artwork. Its measured fill is `rgb(240,240,240)` with an outset border, absolute positioning and z-index 1. The real Area uses a link. This explains the gray slabs and why the disabled sample reveals more artwork. | Extract the real linked card with a local destination adapter. Keep secondary actions as siblings. In every supported state the title, icon and folder tab remain visible. Compare the same Work card in the product and gallery. |
| 5 · [Feature capture](design-system-evidence/03-features.png) versus [Inbox sample](design-system-evidence/04-shell.png) · P0 gallery | Six empty dashed rectangles. All six inputs had opacity 0 and all six lacked the direct child plus SVG that the idle CSS expects. A simulated focus border never activates the real `:focus-within` reveal. | Share the capture form. Idle shows a plus, actual focus shows the caret and prompt, filled shows text, failure exposes retry without replacing the next draft. Click the whole target and exercise Enter and Escape. |
| 6 · [Inspect task rows](design-system-evidence/15-table.png) · P1 gallery | Both unfinished and finished rows render the same checked-square glyph. The example also omits the six-column table. Its appearance cannot validate completion or column alignment. | Render the real completion control and table. Verify unchecked, completed, shared assignments, child expansion, missing due date, and a long title. The accessible name must describe the next action. |
| 7 · [Inspect the Board](design-system-evidence/05-board.png) · P1 gallery + source | The example shows two selects and three aligned titles. Production has seven selects, lane management, quick entry and an extra Done button. The example omits the exact conditions behind the reported misalignment. | Render the full Area header and lane group at real width with zero, one and many cards. Use the [Area migration](#4-the-first-product-migration) as the first end-to-end gallery case. |

Sources · [sample Area and Inbox](../src/dev/GalleryFeatureStates.tsx#L99) · [real link](../src/pages/Areas.tsx#L287) · [link positioning](../src/pages/Areas.css#L206) · [real capture](../src/features/items/InboxPanel.tsx#L244) · [idle plus](../src/features/items/InboxPanel.css#L321) · [sample row](../src/dev/ComponentGallery.tsx#L93) · [table](../src/features/items/ItemTable.tsx#L14).

### 1.3 Do controls still communicate intent in context?

![Default browser reorder buttons sit beside a custom menu whose unavailable action looks enabled](design-system-evidence/13-menus.png)

| Step and evidence | Finding and impact | Change and acceptance check |
| --- | --- | --- |
| 8 · [Menus and reorder](design-system-evidence/13-menus.png) · P1 gallery | The trigger says “Item actions v”. Native Up and Down buttons sit beside custom controls. Edit and disabled Delete both measured 17.97px, identical ink and opacity 1. Disabled state depends entirely on reading “unavailable”. | Use the same menu trigger, chevron, menu rows and compact buttons as production. Show a reason for unavailable actions, keep the disabled treatment distinct and test arrow keys, Escape and focus return. |
| 9 · [Static create](design-system-evidence/06-modes.png) versus [interactive inspector](design-system-evidence/09-interactive.png) · P1 gallery | Unsorted shows Status and Amount together. A full-width glowing Save divides the form. Type, Area, Status, Priority and both dates use identical folder icons. Docked and expanded examples both measured **945.6px** wide at 1100px. Production uses a 340–400px dock and up to 850px expanded. | Use the same field resolver, labeled metadata and footer as the product. Mount each layout in a realistic shell. Assert the dock and expanded widths differ and that switching type only reveals applicable fields. |
| 10 · [Week view](design-system-evidence/14-calendar.png) · P1 gallery | The example has 450px of space for 576px of content. The sixth day is cut at the edge. The adjacent sample stacks empty, loading, error and saving as though they can all be true together. | Give Week a full-width preview plus an explicitly narrow case. Label each mutually exclusive state in a separate cell. A keyboard user must reach the last day and see the selected date. |
| 11 · [320px Board](design-system-evidence/11-mobile-board.png) · P1 shared + gallery | The lane scroller shows 239px of 750px. First and second “Move earlier” controls look the same. One is disabled. Both compute to opacity 1 and `cursor: grab` because every button inside a lane article inherits drag styling. | Scope grab to the handle. Use a named Move action with destination and position, keep the scroll hint visible when needed. Test the first and last positions and moving to an offscreen lane without dragging. |
| 12 · [320px inspector](design-system-evidence/12-mobile-inspector.png) · P1 gallery | The example still says docked. The short heading wraps beside two icon buttons and an inner scrollbar competes with page scrolling. This cannot validate a full-screen editor or on-screen keyboard. | Use an actual narrow overlay with one content scroller and a persistent action footer. Test long titles, validation, dirty dismissal and return focus with the keyboard open. |

Sources · [menu](../src/dev/GalleryExpansion.tsx#L373) · [gallery sizing](../src/dev/gallery.css#L275) · [live examples](../src/dev/GalleryFlows.tsx#L80) · [inspector sizing](../src/features/items/ItemInspector.css#L22) · [expanded layout](../src/features/items/ItemInspector.css#L473) · [lane button styles](../src/pages/AreaBoard.css#L338) · [reorder condition](../src/dev/GalleryFlows.tsx#L644).

![At a 320px viewport the first and second Move earlier controls appear identical](design-system-evidence/11-mobile-board.png)

**Limits** · These are gallery captures plus source inspection. This pass did not reproduce the original cropped rail on a live workspace, re-run the earlier 320px pointer drag failure, test a physical phone, or validate assistive technology. Keep those as open checks. A horizontally scrollable board is intentional. The problem is whether the next destination and a non-drag alternative are discoverable.

## 2. Visual foundations

### Why changing a few token values will miss most of the problem

The app already has [tokens](../src/tokens.css), [shared primitives](../src/components/ui) and [motion guidance](motion.md). The issue is who gets to override them. Global fluid type reaches buttons and fields, shared styles set fractions of a rem, feature selectors repaint nested controls, then the gallery simulates the result in a fourth place.

A source count across 20 CSS files under `src`, excluding `tokens.css`, `gallery.css` and `LandingPage.css`, found **156 direct font-size declarations using 43 distinct px/rem literals**, **50 single-value pixel radius declarations using 13 sizes**, and **50 box-shadow declarations** including resets and token references. These counts measure maintenance surface, not individual defects. Reproduce by stripping comments, counting single numeric px/rem font sizes and single px radii ending in a semicolon, then counting all box-shadow declarations. Track the same scope as migrations land.

### Target scale

Use the existing system font, white surfaces, navy ink and `#5a45e5` accent. Keep the landing page's editorial scale separate. Scope the app and gallery to the same typography root. Preserve browser text zoom. Values below are design targets at a 16px root, expressed as rem in code.

| Role | Size / line height · weight | Use |
| --- | --- | --- |
| Page title | 24 / 32 · 650 | Area, Agenda, Archive. One per page |
| Panel title | 18 / 24 · 650 | Inspector, dialog, menu heading when needed |
| Section title | 15 / 20 · 650 | Lane, results group, card title |
| Body and entry | 14 / 20 · 400 | Rows, descriptions, search and form inputs. Use 16 / 24 for touch entry |
| Action and field label | 14 / 20 · 600 | Buttons, tabs, visible field labels |
| Supporting | 13 / 18 · 400 or 500 | Breadcrumb, helper text, date, secondary action |
| Compact metadata | 12 / 16 · 500 | Count, badge, timestamp. Never the sole instruction or error |

| Foundation | Decision | Guardrail |
| --- | --- | --- |
| Color | Alias existing values into roles for canvas, surface, inset, text, muted text, border, action, selected, focus, critical and success. Give each tinted fill its own foreground. | Keep Area colors decorative. Pair status color with shape and text. Aim for at least 4.5:1 for normal text and 3:1 for essential boundaries and focus against adjacent surfaces. Measure composited colors. |
| Geometry | Reuse the 4, 8, 12, 16, 20, 24, 32, 40 spacing scale. Use 4px within a label pair, 8px between related controls, 16px within panels, 24px between sections. | Default controls 40px high, compact 32px for dense rows, 44px minimum touch target, 48px rail. Keep inputs, text buttons and icon buttons on the same centerline. |
| Shape | 6px small status marker, 8px control, 12px card or popover, 16px dialog. Full rounding for chips, counts and avatars. | Retain the distinctive folder silhouette. A radius change must have a role, including nested surfaces. |
| Elevation | Flat buttons, inputs, tabs and resting cards. Use borders and surface changes. Reserve restrained shadows for floating menus, dialogs, and the object actively being dragged. | Retire `--shadow-button` after removing its consumers. Disabled, focused and selected controls never inherit a decorative glow. |
| Icons | 16px beside text, 18–20px for icon actions, 20px for rail destinations. Standard stroke and optical centering from the existing [Icon](../src/Icon.tsx) set. | Use a visible verb for unfamiliar actions. Every icon button needs an accessible name. Supply a tooltip on hover and focus when the meaning is uncertain. |
| Motion | Use the current 120–150ms feedback tokens for color and border changes. Keep panel transitions in the existing motion system. | No press translation, text resizing or layout jumps. Reduced motion keeps immediate state feedback. Preserve a stable row key through optimistic updates. |

### Ownership and cascade

1. **Foundation** in [tokens.css](../src/tokens.css) owns scales and semantic aliases. Reuse existing values where they fit. Migrate one role at a time so changing a legacy token cannot resize unrelated screens.
2. **Primitives** in [components/ui](../src/components/ui) own typography, dimensions, borders, icons and all allowed states. Variant and size are explicit props. Default a command to `type="button"` after marking intended submits explicitly.
3. **Patterns** own relationships such as labeled input plus error, toolbar plus filter chips, or a lane header plus count. Move a pattern into shared UI when independent features share behavior. Keep domain decisions in the feature.
4. **Feature and page CSS** own placement, wrapping, container rules and domain decoration. Replace `.area-detail-actions button` and `.personal-lanes article button` with layout rules and named slots. Avoid global button resets that silently change every route.
5. **Gallery CSS** owns the frame, labels and state grid only. Forbid it from repainting component descendants. Migrate existing unlayered rules before relying on cascade layers for precedence. An unlayered feature rule can still override a layered primitive.

## 3. Component contracts

### Choose the element by the user's intent

| Question | Component to use | Required behavior |
| --- | --- | --- |
| Where am I going? | Link, breadcrumb, navigation rail | Real destination and current location. Preserve open-in-new-tab, Back, focus and deep links. |
| How am I looking at this data? | View switcher with labeled links for routes, radio group for an exclusive local choice | One current view. Use `aria-current` for the active link. For local tabs use the full tab and panel keyboard model. |
| What should happen now? | [Button](../src/components/ui/Button.tsx) with primary, secondary, quiet or danger treatment | One primary per task region. Secondary cancels or offers an alternative. Quiet reveals tools. Danger is for the final destructive action. |
| Is this setting on? | Toggle, checkbox or switch | Persistent on/off state with a stable name. Use `aria-pressed` for a toggle button. A press during pointer-down is momentary. |
| Which subset is visible? | Filter trigger, choice list and removable chips | Show active count and values outside the popup. A reset returns to unfiltered results without resetting layout. |
| Is the value known? | [Field](../src/components/ui/Field.tsx), input, textarea, native select, searchable picker | Always show the label. Small stable sets may use a native select. For short frequent choices, show the alternatives. For long lists, support search. |
| What is the state of this item? | Badge, status marker, notice, progress | Read-only status has no button affordance. An editable status uses a named trigger. Distinguish “Done” from “Mark done”. |
| What else can I do? | Icon button with overflow menu or popover | Anchor to the trigger, fit the viewport and return focus. Commands belong in a menu. Filters and forms belong in a popover or dialog. |
| Am I editing a record? | Inspector or dialog | Use the same form and validation in every layout. Docked leaves the page usable. A modal makes background content inert, contains focus and restores it on close. |

### State matrix

Each component declares only the states it can actually enter. Keep comparable states visible simultaneously. An unsupported combination gets a short explanation in the coverage list, with no imitation control.

| Family | Comparisons to pin | Live checks |
| --- | --- | --- |
| Command and icon action | Rest, hover, keyboard focus, pressed, disabled, pending | Space and Enter work once. Pending reserves label width and blocks duplicates. Disabled never shows a wait cursor. |
| Link, rail, toggle, view choice | Rest, hover, focus, active/current, current + hover, current + focus, expanded where applicable | Current route and open panel remain distinct. Focus wins over hover and survives scroll. |
| Text, select, capture | Empty, focused, filled, filled + focus, invalid, invalid + focus, read-only, disabled, saving, retry | Error has an ID associated with its field and `aria-invalid`. Typing keeps the caret. A failed submission cannot overwrite the next draft. |
| Task, card and row | Rest, hovered, focused, selected, completed, pending, failed, long content, nested, shared/read-only | One clear open target. Completion, disclosure, drag and menu are sibling controls. Opening one action does not activate the row. |
| Menu and overlay | Closed, open, highlighted, unavailable, nested confirmation, loading, empty, failed | Opening moves focus appropriately. Escape closes the innermost layer first. Outside dismissal respects dirty drafts. |
| Move and reorder | Handle available, dragging, before, after, valid lane, invalid target, saving, rollback | Insertion marker stays visible. Keyboard and pointer reach the same destinations. Announce the resulting position or error. |
| Async region | Initial loading, empty, filtered empty, content, refreshing, offline with content, failure, retry | Never replace useful content with a blank screen during refresh. Failure identifies the affected record and gives the next action. |

**Precedence** · Disabled and pending suppress activation and hover decoration. Invalid retains its border and message during focus. Focus uses a distinct 2px outer ring separated by a 2px gap, independent of foreground color. Reserve 4px at scroll edges or use a tested inset treatment. Selection persists under hover. Use system outlines in forced colors. A compact or touch variant changes geometry only.

**Implementation boundaries** · Extend the existing Button and IconButton with size and pending state. Give Field a stable control ID, hint ID and error ID. Keep native inputs. Share a small set of controls for view selection, popovers, action menus, row actions, status and empty or failed regions. Use the existing dialog and motion infrastructure. Do not introduce a second component framework or move Convex ownership into visual components.

## 4. The first product migration

### Area Detail as a reference screen

The original personal route bypassed the existing detailed table. The new route restores it as the default, preserves a previously chosen Board and supports the existing Calendar URL. Area and Tags import the same table and layout rules. The grouped board remains a lane arrangement. See [product scope](../V1_SCOPE_REV2.md#L95).

| Region | What the user sees | What moves out of the way |
| --- | --- | --- |
| Location | **Areas › Work** in 13px supporting text. Align its left edge with the title and content. Truncate the current name first. | Avoid putting location in the same tall row as four competing actions. |
| Identity and actions | Folder, **Work**, a named **Area actions** overflow control and one flat filled **+ New item** at the end. | **Edit area** and **Export area…** live in Area actions. Keep export discoverable and describe its scope and format. Preserve authorization. |
| View | **Table · Board · Calendar** in a single persistent group with an unmistakable current state. | Calendar leaves the edit toolbar. Present only supported views in shared workspaces. Preserve the current Calendar URL. |
| Find and arrange | Search, **Filter** with active count, **View options**. Show removable chips only when filters apply. | Priority, tags and completed range move into Filter. Columns/Grouped list, swimlanes, density, card fields and Manage lanes move into Board options. |
| Content | The current view fills the remaining space. New item opens the complete form. **+ Add task** creates in that lane and makes inherited status visible. | Show drop guidance during dragging. Do not permanently repeat “Drop a task here” in every empty lane. |

**Behavior to specify before coding**

- **View continuity.** Resolve an explicit URL first, then a valid saved personal preference, then Table for a new personal Area. Keep Board for people who chose it. Changing view preserves area, common search, filters and selected item. Back returns to the previous context. Show an undated count and a way to see unscheduled records in Calendar.
- **Table.** Restore Title, Type, Status, Priority, Due date and Tags, including parent/child disclosure. Use proper header associations. At narrow widths prioritize title, status and due date, then reveal the remaining fields in row details. Preserve the task/assignment distinction for shared records.
- **Board.** Reserve one equal-height header row for label, count and optional action in every lane. The [current minus](../src/pages/AreaBoard.tsx#L404) toggles a shared preference for all Done lanes. Make that scope explicit with **Collapse completed lanes** in View options. If direct lane disclosure is wanted, provide the same chevron and `aria-expanded` per lane with per-lane state. Do not make a local-looking button change several lanes silently.
- **Filter integrity.** The [reset handler](../src/pages/AreaBoard.tsx#L151) clears query, priority and tag while [the completed range](../src/pages/AreaBoard.tsx#L306) participates in the count and can hide a whole lane. Derive chips, count, reset and empty-state copy from the same filter model. Give search its own clear action. Test “Hide done” as the only active filter.
- **Narrow layout.** Keep the three view destinations on one row. Move settings into a labeled sheet. Keep the new-item action reachable. At 320px show a lane position cue and a Move command with destination and order. Never require a drag across an invisible target.

**First migration passes when** the same populated Area can move from Table to Board to Calendar and back without losing context, the three lane titles and first entry controls align within 1 CSS px, and New item keeps the shared primary styling in the actual page. Record loading, keyboard navigation, a long name, failed capture and recovery, and a reopened inspector.

## 5. Rebuild the gallery around production

The current [gallery](../src/dev/ComponentGallery.tsx) is a useful isolated environment. Keep it dev-only and local. At 1100px the document measured **22,110px** tall. At 320px it measured **40,214px**. The two comparison sections contain **88 + 84** samples. The browser found 301 rendered, enabled, nonnegative-tab-index candidates across the 1100px page. This is a DOM count, not a manual count of keyboard stops.

### Navigation and comparison

1. Provide a searchable section list for **Foundations, Controls, Patterns, Screens, Flows**. Keep current hashes as aliases. Link to the family, viewport and selected case. Provide a small sticky toolbar and a jump back to the index.
2. Make **Compare** the default for a family. Align the control baseline independently of the description. Give each column the same label band. Put long implementation notes below the grid. Let users pin a reference state while scrolling locally or compare two states stacked on a phone.
3. Separate **Compare** from **Try it**. Static examples are inert with readable captions outside the inert subtree. One live example per family supports keyboard, pointer, reset and error injection. Avoid hundreds of decorative tab stops.
4. Show provenance as **Production**, **Local data**, or **Illustration**. Make clear whether the markup is shared, which data adapter is running and which actions are simulated. Exclude illustrations from product regression approval.
5. Add real host presets for rail, toolbar, panel, calendar and full page. Display available container width. Always offer a long-label case, empty case, populated case and constrained-width case. Freeze the clock and seed data for comparisons.

### How a component becomes verifiable

| Owner | Implementation change | Proof |
| --- | --- | --- |
| Feature | Separate the presentational Area card, capture form, lane, table row and inspector content from routing, persistence and subscriptions. Accept typed data and callbacks. Keep stores, permissions and optimistic reconciliation in the existing owner. | Product and gallery import the same renderer. Gallery examples make no writes to user workspaces. |
| Primitive | Give normal pseudo-classes and pinned preview states a common style source. Use actual DOM properties for disabled, checked, selected, invalid, expanded and busy. Keep explicit state forcing gated to development. | A pinned focus view and real keyboard focus match in outline, offset, border, shadow, fill and geometry. The production bundle has no gallery route or preview controls. |
| Gallery | Replace copied CSS in [gallery.css](../src/dev/gallery.css#L159) and duplicate markup in [feature states](../src/dev/GalleryFeatureStates.tsx), [inspector](../src/dev/GalleryFlows.tsx) and [static examples](../src/dev/GalleryExpansion.tsx) incrementally. | Remove each imitation when its real counterpart passes. Product-only selectors cannot be patched from gallery CSS to make a screenshot pass. |
| Tests | For each case store its ID, renderer, fixture, supported states, accessible name, viewport, actions and expected outcome. Check the live example with real Tab, hover, pointer-down, release, Space, Enter and Escape as applicable. | Run the same case in a production-like host and the comparison frame. Diff computed values and screenshots. Check visibility, semantics and focus movement separately. |

### Cases that should block approval

- The rendered card's center is an opaque empty overlay, the title is hidden, or a capture field has neither plus nor visible text.
- A command reports selection, a selected view has no programmatic state, or a keyboard ring disappears because of foreground color, clipping or stacking.
- The inactive action appears identical to the available action. A disabled control shows a progress cursor, or a child action inherits the drag cursor.
- A dialog or inspector silently loses a dirty draft. A retry overwrites a later capture. Modal focus escapes or fails to return to the trigger.
- The only route to an action is hover, right-click, or drag. The page itself scrolls horizontally. A local scroller hides a destination without a visible way to reach it.

## 6. Delivery and verification

### Automated checks

Run the [Chrome flows](../README.md#check-the-refactored-components) on local Vite and Convex. Each script writes to its own directory under `test-results/`. The inspector check samples panel and main bounds on each animation frame and verifies draft retention through a collapse and reopen. The view check compares lane positions, keyboard focus, filters and navigation. The Agenda check covers creation, completion and navigating out of the selected week. The workspace check covers placement and focus return at three widths.

### Remaining verification and migration

The gallery’s full-page Board, Agenda, Calendar and shell samples are illustrative. Use the actual page tests as the acceptance evidence for those surfaces. Read-only inspector samples simulate links and history. Archive, Login and the broader Collaboration screens still contain feature-specific controls. A complete visual-diff gate and a CSS boundary linter are future work. The checklist below is the full sign-off target, including physical devices.

### Test and sign-off checklist

- [ ] **Widths** · 1440×900, 1100×720, 768×1024, 390×844 and 320×744. Repeat critical cases with Inbox open and closed, inspector docked and expanded, 200% zoom and reduced motion. Test a physical touch device separately.
- [ ] **Visual** · Compare resting, hover, keyboard focus, pointer-down, release, selected, disabled, pending and error states where supported. Keep the same theme, device scale, fonts, locale, viewport, seed and clock for before/after images.
- [ ] **Interaction** · Tab through the rail, capture a thought, create an Area, open an item, change view, move a card, edit and dismiss. Check Escape one layer at a time. Test every operation with a keyboard and visible focus.
- [ ] **Motion** · Record plus → type → Enter → optimistic row → server acknowledgement. Inspect the frame before each change, the first changed frame and the settled state. Reject duplicated rows, dropped characters, transient blank frames or focus jumps.
- [ ] **Recovery** · Inject delayed and failed responses for Inbox, Board, Areas and Tags. Retry out of order, switch workspace, return, reload and check draft isolation. Keep session-only recovery clearly described.
- [ ] **Automation** · Start with [capture flow](../tests/capture-flow.mjs), [product polish](../tests/product-polish.mjs) and [capture failures](../tests/capture-failures.mjs). Add a dedicated state-parity suite and 320px drag regression. Run `pnpm run build` and `pnpm exec vitest run` for implementation changes. These are proposed gates, not tests run for this document.
- [ ] **Review** · Check contrast on actual backgrounds, forced colors, accessible names and announcements with a screen reader. Log visual differences separately from behavior failures. A gallery screenshot alone cannot establish accessibility or product parity.

**Definition of done** · A reviewer can choose a component, see every applicable state together, reproduce the interaction, and open the same component in context. The app and the gallery agree because they use the same component and styles.
