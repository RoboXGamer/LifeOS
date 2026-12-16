# LifeOS TODO / Refinement Backlog

> Capture-only. Implementation tabhi jab explicitly "implement karo / go" bole.
> Status: open / clarifying / planned / deferred / done
> Purane entries delete nahi honge — status update hoga.

Last updated: 2026-12-16

---

## Capture & Organize

### 2026-12-16 — Create Areas inline in the grid

- **Status:** done
- **Done (2026-12-16):** `+` card click par inline name input (folder/purple defaults, card hi preview — deco + title row mein input), Enter se optimistic create (`createArea` ab success boolean deta hai; failure par name preserve karke inline wapas + retry), Escape cancel with focus back to `+` button, empty name create nahi karta. Edit grid se hata diya — ab edit sirf specific Area detail page ke "Edit Area" button se khulta hai centered modal mein, jisme live preview card (icon/color/name reflect) ke saath Name + Description + Icon + Color sab edit hote hain. Grid/list dono views verified.
- **Direction:** Replace the create-only side inspector with an inline name input in the existing `+` Area card. The card itself becomes the preview in the grid, so a separate preview and form are unnecessary. This supersedes the create-flow direction in the older form mockup entry below; edit behavior still needs a decision.
- **Why:** Only a name is required. The subtitle, title icon, separate preview, and “Customize appearance” / “Add description” rows in the mockups added UI without helping the fastest path. Keep sensible folder and purple defaults and let the user create where the result belongs.
- **Proposed interaction:** Activate the existing `+` card, focus a name input inside that card, and reflect the typed name in its normal card appearance. Enter or a clear submit action creates the Area; Escape cancels and restores the `+` card. Show an optimistic card immediately on submission, reconcile it with the server result without duplicates, and preserve the name and offer retry if saving fails. Empty names must not create an Area.
- **Consider when implementing:** Support grid and list views, keyboard and screen reader access, and mobile sizing. Avoid creating a persistent Area merely by typing. Decide separately where icon, color, and description can be edited after creation, including whether custom colors remain available.
- **Scope:** Capture the idea only; no implementation authorized yet. Relevant files: `src/pages/Areas.tsx` and `src/pages/Areas.css`.

### 2026-12-16 — Empty states ki jagah interactive skeleton `+` row/card (Inbox + Areas)

- **Status:** done
- **Done (2026-12-16):** Inbox mein top form + "Your mind is clear" hata kar list ke top par permanent skeleton row (left `+` tile; row hamesha input hi hai (idle click-to-expand hata diya gaya — woh 2-click flow tha), panel open par auto-focus taake seedha typing (1 click), save ke baad blank focus, Escape text clear karta hai / khaali ho to panel close); Ctrl+Space capture shortcut remove kar diya (hint bhi nahi); shared-workspace destination selector skeleton ke upar compact row mein rakha. Areas mein header "New Area" button + "Create your first Area" EmptyState hata kar grid/list ke logical end par permanent `+` card. Build + visual verify (desktop/mobile, grid/list, save/Escape flow) done.
- **Gist (user wording):** "remove that 'Your mind is clear' thing — woh text content nahi chahiye in that pane. Instead woh joh upar alag se FORM INPUT section hai woh part should be integrated below section only. Matlab SKELETON row item UI banao that is semi transparent and when we click on it it adds the new task and we can store what we want to. Toh that needs DYNAMIC UI but we have solidjs powers to make such best component. And woh SKELETON should have just that rectangle slightly semi transparent and same style as waha joh row aayegi baad mai, but instead of any text just ek PLUS ICON in that will be enough for users to know ki they can save items here. Yeh same ideology for the MAIN areas section also — show that areas component semi transparent way and instead of this bekar ka placeholder text that we have zero areas remove it."
- **Context / kyun:** Screenshot `02-areas-grid.png` fresh/zero state dikhata hai — left Inbox pane mein upar alag form section ("Capture without organizing" + input) aur neeche bada text empty-state ("Your mind is clear"), right main Areas mein bada "Create your first Area" placeholder. User ko yeh text-heavy placeholders bekar lagte hain. Uske hisaab se jagah ki _shape_ hi affordance hai: jo rectangle baad mein real row/card banega, wahi semi-transparent skeleton pehle se dikhe, andar sirf `+` ho — user bina bole samjhega ki yahan click karke item save kar sakte hain. Capture form top-section mein alag nahi, list section ke andar hi integrated ho jaye.
- **Affected area / files:**
  - Screenshot: `C:\Users\A5IN\Coding\Workspace\experiments\lifeos-refinement-audit\screenshots\desktop\02-areas-grid.png`
  - Inbox: `src/features/items/InboxPanel.tsx:170-220` (top `.inbox-capture` form — label, input, `+` submit, Ctrl+Space hint, shared-workspace destination selector), `:251-260` (`<For>` fallback `EmptyState` "Your mind is clear"), `:263-307` real `.inbox-item` row jiska style skeleton mirror karega, `:124-133` `capture()`/`quickCapture` logic jo reuse hogi
  - Inbox CSS: `src/features/items/InboxPanel.css:129-213` (`.inbox-capture`), `:216-299` (`.inbox-list-heading`, `.inbox-list`, `.inbox-item` dimensions)
  - Areas: `src/pages/Areas.tsx:213-227` (`areas.length > 0` Show ka fallback `EmptyState` "Create your first Area"), `:228-295` real `.area-item` card, `:429-437` existing `AreasSkeleton` (loading ke liye 3 blank cards — is naye interactive add-skeleton se confuse na ho, styling base reuse ho sakta hai)
  - Areas CSS: `src/pages/Areas.css:97-253` (`.area-item`, `.areas-grid.view-list .area-item`, `.areas-empty-fill`)
  - Global shortcut: `src/App.tsx:100,108` — Ctrl/Meta+Space par `#quick-capture` input ko `focus()` karta hai; input in-list dynamic row mein shift hoga to yeh focus target bhi redesign hoga (skeleton auto-expand + focus?)
  - `src/components/ui` — `EmptyState` primitive yahan se hat jayega (globally remove nahi karna, baaki usages check karne honge); naya reusable dynamic skeleton-add component yahan ya feature folder mein bann sakta hai
- **Rough plan / steps:**
  1. **Design spec (dono jagah common):** Skeleton = exactly wahi rectangle jo real item lega (Inbox mein `.inbox-item` row size, Areas mein `.area-item` card size — grid view mein card, list view mein row), slightly semi-transparent, andar **koi text nahi, sirf ek `+` icon**. Visual se hi samajh aaye ki click karne par yahi jagah item banegi.
  2. **Inbox — top form integrate karo:** `.inbox-capture` wala alag upar ka form section hatao; capture input list section ke andar skeleton row se bane. Solid dynamic component banao: signal-controlled `Show` — idle mein semi-transparent `+` row (button), click par **usi box mein** editable input row morph ho (autofocus), type karke save (Enter/`+`) par existing `capture()`/`items.quickCapture(cleanTitle, workspaceId)` logic chalega. Save ke baad wahi row asli `.inbox-item` ban jaye / nayi skeleton row wapas aa jaye; Escape/empty par bina save kiye skeleton par revert. Error par purana title-restore behaviour preserve.
  3. **Inbox — empty state replace:** "Your mind is clear" `EmptyState` fallback hatao; zero items par list mein sirf ek skeleton `+` row dikhe.
  4. **Areas — main section:** "Create your first Area" `EmptyState` + "Create an Area" button fallback hatao; zero areas par grid/list mein ek semi-transparent `.area-item`-size `+` card dikhe, click par existing `openEditor("new")` → `AreaEditor` flow khule. Header ka "New Area" button assumed rehta hai (user ne usko hatane ko nahi bola).
  5. **A11y:** Bina text ke skeleton button par `aria-label` (e.g. "Add to Inbox" / "Create a new Area"), visible focus ring, keyboard activation; dynamic input par proper label (visible text nahi to `aria-label`/`sr-only` label).
  6. **Verify:** `pnpm run build`; manual check — zero state, items ke saath state, shared-workspace destination case, Ctrl+Space shortcut, drag-drop (Inbox items draggable hain, skeleton nahi hona chahiye), mobile panel width par row fit.
- **Priority guess:** Medium-High — yeh core capture interaction pattern hai aur first-run/zero experience hi is screenshot mein dikh raha hai; effort medium (InboxPanel restructure + dynamic component), Areas side comparatively chhota hai.
- **Open questions:**
  - Inbox mein skeleton "add row" items hone par bhi list ke end (ya top?) par permanently dikhega, ya sirf zero-state fallback hai aur top form ki jagah lega? (Assumed from "form integrated below section only": add-row list mein always rahegi, alag top form pura hat jayega.)
  - Top form ke andar shared-workspace wala destination selector ("Private Inbox · {workspace}" / multi-workspace select, `InboxPanel.tsx:171-198`) aur Ctrl+Space hint — inka kya hoga jab form hat jayega? Destination selector heading row mein shift hoga ya editing-state row mein aayega?
  - Areas mein bhi kya existing areas ke baad ek `+` skeleton card grid mein append hoga (permanent add-card), ya sirf zero-state mein dikhega? Header "New Area" button rahega ya uski jagah bhi sirf yahi card hoga?

### 2026-12-16 — Create/Edit Area form: kharab UX, extra items reduce karke pleasing mockup banana hai

- **Status:** done
- **Consolidated (2026-12-16):** Yeh entry inline-create entry ke saath consolidate ho gayi. Create ka alag form/mockup hi nahi raha — create ab `+` card ke andar inline hota hai (sirf naam required, saved defaults). Edit ke liye detail page modal mein clutter-reduction ideas apply hue: koi header description line nahi, live preview card sabse upar, icon/color compact pickers, description sirf edit modal mein. Isliye separate mockup-thread tracker band — purani entries rakhi hain, nayi planning is file ke inline entry se hogi.
- **Mockup thread:** [Mockup: Create an Area form — reduce UX clutter](t3-thread://v2/595b95c5-2ffd-4bd7-af81-3765f3e50d75/thread:mcp:7dbcd303-7f44-40bd-aa76-29a0747386f2:c591f44f-bbb0-4804-8f3c-2631d39edcc8:0) (Codex, gpt-6.1-terra, reasoningEffort low — critique + mockup image only, production implementation nahi; mockup save path brief mein diya: `C:\Users\A5IN\Coding\Workspace\experiments\lifeos-refinement-audit\mockups\create-area-redesign.png`)
- **Gist (user wording):** "create a new thread iske liye codex ka gpt 6.1 low par thread create karo and ask it to generate a better mockup UI image to have this more fixed, fix se matlab hai kitna kharab ux and extra items in current that we can remove and reduce down and make it more pleasing" (attached screenshot: current "Create an Area" panel)
- **Context / kyun:** Current form mein sirf **Name required** hai, lekin UI chaaron sections (Name, Description, Icon, Color) ko equal weight deta hai — optional Description ka bada 3-row textarea, 10 icons ka grid, aur 8 color swatches ke saath disconnected "Custom" native color picker sab ek saath mangte hain. Result: form bhari lagta hai, bahut saara khaali white space hai, aur result (area card kaisa dikhega selected icon/color/name ke saath) ka koi live preview nahi hai. User chahta hai pehle ek dedicated thread mein **better mockup image** bane jo dikhaye kitna kuch current mein extra/redundant hai jo remove/reduce ho sakta hai — implementation is thread mein nahi, mockup review ke baad hogi.
- **Affected area / files:**
  - Screenshot (user attached): `C:\Users\A5IN\.t3\userdata\attachments\mcp-launch-d93a236b2b576d3596ac6188dabe66a2ef2f8a9ec68e1ee6a42a420dc8ae7141-1fac33cc-2659-4dbf-9237-7d8ca9019db3.png`
  - `src/pages/Areas.tsx:313-427` — `AreaEditor`: docked `Modal` (`#area-inspector-host` mein mount), header description "Give this part of life a clear identity.", Name input (required, maxlength 80, autofocus), Description textarea (rows=3, maxlength 5000, placeholder "What belongs here?", save par empty → `undefined`), Icon fieldset (10 icons `:22-33`, default `folder`, hidden input), Color fieldset (8 colors `:34-43`, default `#5a45e5`, + Custom `<input type="color">`), footer Cancel / Create Area (edit mode mein Save changes)
  - `src/pages/Areas.css:257-345+` — `.area-dialog`, `.area-choice-field`, `.area-icon-grid`, `.area-color-grid`, `.custom-area-color`, `input[type="color"]` styles (Custom picker ka boxy look yahin se aata hai)
  - Live preview ka target: real `.area-item` card `src/pages/Areas.tsx:231-292` (deco blobs + bada icon + title row) — mockup mein preview isi card jaisa dikhna chahiye
  - Design background: LifeOS tokens/primitives (Phase 2/4 refinement, branch `refinement/phase-1-2`), primary purple `#5a45e5`, dark mode skip hai — mockup light theme hi rakhe
- **Rough plan / steps:**
  1. Dedicated Codex thread (GPT-6.1, low reasoning) mein yahi brief bhej ke mockup generate karwana hai — is capture thread mein implementation nahi hogi.
  2. Mockup thread pehle current UX ka critique de: kaunsi items extra hain, kaunsi demote/remove hon (candidates: Description ko create-flow se hata ke collapsed optional banana ya single-line, Icon grid ko compact/collapsed picker, Custom color ko swatches ke saath integrate ya advanced ke andar, header ke neeche description line, extra white space).
  3. Ek reduced, pleasing version ka mockup image bane: Name primary + sensible defaults (icon/color pehle se selected) taaki sirf naam likh ke ek click mein area ban jaye; icon/color ek compact row/popover mein; possible ho to selected icon+color+name ka live mini area-card preview.
  4. Deliverable: before/after mockup image file + "removed / demoted / kept" list with reasoning. User mockup approve karega tabhi production implementation (is thread mein "implement karo / go" ke baad).
- **Priority guess:** Medium — Area creation first-run core flow hai aur form pehli impression banata hai; mockup wala step jaldi/cheap hai, asal implementation mockup ke baad decide hogi.
- **Open questions:**
  - Description create ke time dikhayein hi nahi (baad mein edit se add ho), ya collapsed "Add details" ke andar single-line rakhein?
  - Custom color picker rakhein (demote karke) ya remove karke sirf 8 curated swatches rakhein?
  - Icon selection: pura 10-icon grid rakhein, ya compact row + overflow/popover mein baaki icons?
  - Mockup mein live area-card preview state dikhna chahiye ya sirf clean form?

## Inspector

_(entries yahan aayengi)_

## Today / Calendar

_(entries yahan aayengi)_

## Mobile / Tablet

_(entries yahan aayengi)_

## Collaboration

_(entries yahan aayengi)_

## Perf

_(entries yahan aayengi)_

## Tooling

_(entries yahan aayengi)_

## Unsorted / General

### 2026-12-16 — Auth bootstrap screen: bottom extra line hatana

- **Status:** done
- **Done (2026-12-16):** Loading fallback se sirf `<p>Creating a private space for what matters.</p>` hatayi — ab icon + "Preparing your Life OS" hi dikhta hai. Error state ka `<p>{message()}</p>` + Try again unchanged hai (alag element hai), `.auth-bootstrap p` CSS error state ke liye waisi hi rakhi.
- **Gist (user wording):** "yeh wali screen par we dont need the bottom most extra line — sirf icon and 1 liner subtitle is fine I guess to grab users attention and convey the point to it what we doing"
- **Context / kyun:** Screenshot `00-auth-bootstrap-loading.png` mein 3-line stack hai — `L` icon, title `Preparing your Life OS`, aur sabse neeche subtitle `Creating a private space for what matters.` User ke hisaab se teesri line redundant hai; icon + 1 liner hi attention grab karke convey karne ke liye kaafi hai ki kya ho raha hai.
- **Affected area / files:**
  - Screenshot: `C:\Users\A5IN\Coding\Workspace\experiments\lifeos-refinement-audit\screenshots\desktop\00-auth-bootstrap-loading.png`
  - `src/auth/context.tsx:158-166` — `.auth-bootstrap` fallback markup; `<p>Creating a private space for what matters.</p>` (line 165) hi bottom line hai
  - `src/index.css:206-232` — `.auth-bootstrap`, `.auth-bootstrap p` styles (check karna: error state bhi isi `<p>` ko message ke liye use karta hai, CSS blindly remove nahi hoga)
- **Rough plan / steps:**
  1. Non-error fallback se sirf `<p>Creating a private space for what matters.</p>` remove karo; icon + `<strong>Preparing your Life OS</strong>` rakho.
  2. Error state (`We couldn’t open your space` + message + Try again) unchanged verify karo.
  3. Agar `.auth-bootstrap p` CSS ab sirf error state ke liye bacha hai to wohi rehne do (ya naming cleanup alag se socho, is entry mein nahi).
  4. `pnpm run build` + manual bootstrap-loading check.
- **Priority guess:** Low (cosmetic, 1-line removal) — lekin quick-win hai.
- **Open questions:** Final ek-line wording `Preparing your Life OS` hi rahegi, ya icon + subtitle style mein koi aur short line chahiye? (Assumed: title hi single line rahegi.)

### 2026-12-16 — Archive main sidebar tab nahi hona chahiye, deeper secondary jagah rakhna hai

- **Status:** clarifying (direction clear, exact placement abhi pick nahi)
- **Gist (user wording):** "Archive ek main tab nahi hona chahiye, like user ko woh frequently nahi chahiye, toh woh kahi na kahi humme deeper settings ya profile ke under three hamburger ya kahi rakhna hai. Archive page rahega but woh main sidebar mai main tab nahi hai yeh note karo."
- **Context / kyun:** Archive infrequent-use hai — roz ke tabs (Areas, Workspaces, Today, Upcoming, Tags) ke saath main icon rail mein ek prime spot lena clutter hai. Page khud permanently rahega (archived items/areas/workspaces restore karne ke liye zaroori utility hai), bas uska entry point main navigation se hata ke secondary/deeper jagah pe jayega jahan user ko kabhi-kabhi dhundhna pade to mile, lekin roz dikhe nahi.
- **Affected area / files:**
  - `src/App.tsx:21-28` — `navItems` array; `{ id: "archive", label: "Archive", icon: "archive" }` (line 27) hi sidebar icon button banata hai (`:151-163` render, active state `navActive()` se `/app/archive` par)
  - `src/router.tsx:52` — route `{ path: "/archive", component: Archive }` **rahega**; page `src/pages/Archive.tsx` unchanged (items + areas + workspaces — teeno ke archived sections, restore actions)
  - Candidate placement — Profile/Account popover: `src/features/workspaces/WorkspaceMenu.tsx` (sidebar neeche avatar "MY" trigger `:40-61`, popover `:68-187`, header mein "Account" `:69-85`). Yahan pehle se ek **alag matlab wala "Archive" action hai** — footer `:168-185` mein active workspace ko archive karne wala danger button. Page-link add karne par dono "Archive" labels clash honge, naming decide karni hogi.
  - Candidate placement — overflow menu: `src/Icon.tsx:12,42` par pehle se `settings` aur `more` (ellipsis, three-dot) icon names maujud hain; koi global Settings page abhi hai nahi (Workspace settings sirf Collaboration page mein `WorkspacePeople.tsx` ke andar hai), isliye "deeper settings" option ka matlab naya surface banana bhi ho sakta hai — scope bada hoga, isiliye profile/overflow zyada likely.
  - Mobile/tablet shell bhi isi sidebar/navItems ko use karta hai (`src/App.css` responsive rules) — secondary entry point mobile par bhi reachable hona chahiye, sirf desktop hover/popover par dependency nahi.
- **Rough plan / steps:**
  1. `navItems` se `archive` entry hatao — Archive sidebar icon button gayab, baaki 5 tabs unchanged.
  2. Secondary entry point add karo (placement final hone par): profile/Account popover ya three-dot overflow menu mein ek "Archive" link → `/app/archive`, click par popover/menu band (WorkspaceMenu mein existing Log in link `:148` wala pattern).
  3. Naming clash resolve karo: popover footer ka existing "Archive" (workspace archive action) vs naya page link — label alag rakho (e.g. page ke liye "Archived" / "Open Archive") taaki ek hi menu mein do "Archive" na ho.
  4. `/app/archive` par active-state ka socho: main tab hatne ke baad sidebar mein koi persistent active indicator nahi hoga — acceptable hai ya secondary trigger ko active style mile, decide karo.
  5. Verify: `pnpm run build`; desktop + mobile dono shell mein Archive reachable hai, route direct `/app/archive` abhi bhi chalta hai.
- **Priority guess:** Low-Medium — sidebar simplification ke theme ka hissa hai aur implementation chhota hai, lekin exact placement decide kiye bina start nahi hoga; discoverability ka trade-off bhi sochna padega (infrequent users ko milega ya nahi).
- **Open questions:**
  - Exact placement kaunsi: profile/Account popover, three-dot (⋯) overflow menu, ya naye deeper Settings surface ke andar? (Teeno options user ne khud bole hain — "settings ya profile ke under three hamburger ya kahi".)
  - "Three hamburger" se matlab three-dot overflow (⋮/⋯) hai ya hamburger (☰) menu? Aur kya woh menu sidebar ke bottom/profile area mein hoga?
  - Agar popover mein gaya to page-link ka label kya rahega, taaki workspace-archive action wale existing "Archive" button se confuse na ho?

### 2026-12-16 — Areas grid: docked editor khulne par cards stretch/reflow hote hain (deferred)

- **Status:** deferred (user ne 2026-12-16 ko "Sirf Inbox fix karo abhi" bola — Areas fix baad mein)
- **Gist (user wording):** "`+` on area click karne par right panel opens up that is fine but that shifts the whole UI and grid recalculates the size of that card and makes the button the user just clicked massive — bekar UX hai, uska solution you had to tell me."
- **Context / kyun:** `+` card (aur real area cards bhi) click par docked AreaEditor khulta hai to `#app` grid 4th column `0` → `minmax(360px, 400px)` kar deta hai (`src/App.css:110-111`), main area utna sikud jata hai. Areas grid `repeat(auto-fill, minmax(min(100%, 300px), 1fr))` (`src/pages/Areas.css:89`) ke 1fr tracks dobara stretch hote hain (3 columns → 2, har card ~443px), aur last item (`+` card) next row mein massive ban jata hai. Yeh reflow Inbox dock toggle aur item inspector par bhi hota hai (pre-existing).
- **Planned fix (discussed, not yet approved/implemented):** Grid tracks fixed-size karo — `repeat(auto-fill, minmax(min(100%, 300px), 300px))` + `justify-content: start` (list view ka `1fr` rule unchanged). Cards kabhi stretch nahi honge; docked editor par card row change ho sakta hai lekin size same rahega. Alternative: New Area editor centered overlay (non-docked) — zero reflow lekin create/edit inconsistent.
- **Verify (jab implement ho):** `+` card click → editor open par card size same 300×230, koi massive stretch nahi; Inbox/inspector toggle par bhi cards resize na hon; `pnpm run build` + screenshots.
