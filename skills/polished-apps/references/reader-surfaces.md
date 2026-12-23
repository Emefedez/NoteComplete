# NoteComplete menus, dialogs and movable windows

Paths below start in `apps/reader/` unless stated otherwise. Compare the new control with a sibling running at the same UI zoom and input density. Read the final computed style because later rules and media queries refine the defaults.

## Select the closest example

| User task | Reference | What to reuse |
| --- | --- | --- |
| Run a command | `index.html` → `#fileMenu` | `details.menu.bar-menu`, summary, `.menu-content`, `data-icon`, optional `kbd`, separators and palette label |
| Operate on a selection | `context-menu.js` → `openContextMenu(x, y, entries, options)` | Entry objects with label, icon, key and run. Use the existing disabled, checked, danger and submenu states. The helper owns placement, keyboard traversal and cleanup. |
| Pick a creation method | `#newNoteMenuDialog` | Fit-content height, grouped two-column choices and compact help text. Skip tabs for a short single task. |
| Find one of many actions | `#exportDialog`, `app.js` → `setExportTab` | Import, export and share tabs with an icon, short title, optional description, grouped actions and persistent footer |
| Complete successive setup steps | `#cloudGuideDialog`, `.cloud-guide-dialog[open]` in `style.css` | Steady height capped by available space and UI zoom, including short steps |
| Read shortcuts while editing | `cheat-sheet.js`, `cheat-sheet.css` | Nonmodal helper, compact draggable heading, keycaps and descriptions. The separate `cheatsheet-html.js` renders study content. |
| Work beside a note | `app.js` → `quizWindow`, `practiceWindow`, `scratchDialog` | Shared `floatingWindow`, stack, tray and stable per-tool key |
| Edit a component | `prefabs/kit/window.js`, `prefabs/kit/kit.css` | `movableWindow`, shared geometry helpers, responsive editor layout and phone behavior |

## Menus and popups

Use `icon()` from `icons.js` or the host's `data-icon` wiring. Use `--control` (28px pointer, 36px touch), `--radius` (6px), `--radius-box` (8px), `--menu`, `--surface`, `--line` and `--shadow-pop`. Match a sibling's spacing. The menubar menu base has 5px padding. Reserve stronger accent and semantic tones for selected states and feedback. Keep a visible label or accessible name for every action.

Use an existing command or proxy when exposing an operation in another menu. Close the parent before launching the next dialog. On Escape, dismiss the deepest open submenu first and return focus to its opener. Keep tool options from covering the selected content. Use the radial `quick-menu.js` only for the existing gesture workflow. Check a submenu against both viewport edges.

## Tabs and stable sizing

1. Group by task. The Export hub uses three equal columns for its tab buttons, then two columns of grouped actions at widths from 680px. At 520px and below its tabs stack. For a movable editor, base reflow on the available container. Keep headers succinct and place optional detail in muted secondary text.
2. Use a named tablist, buttons with `role="tab"`, `aria-selected` and `aria-controls`, and labelled tabpanels. Hide inactive panels from input and assistive technology. Restore a saved tab only when still available. Keep draft values across changes. For ordinary forms, use arrow keys between tabs and Tab into the form. The Export hub has specialized Tab/Shift+Tab cycling, arrow navigation and numbered actions. Keep those shortcuts local to the hub.
3. Fit normal states at first open. Use `auto minmax(0, 1fr) auto` grid rows and `min-height: 0` on the flexible body. A single chooser can size naturally. For multiple tabs, size to the most demanding normal panel once and cap to available space. Exclude long result lists from that measurement. The Export hub uses a 760px width cap and 680px height cap. Use its structure and select dimensions for the actual task.
4. Keep the outer position, size, tabs and action row steady when content changes. Leave space for a single status line if progress or validation is expected. Wrap explanatory text and allow columns to shrink with `minmax(0, 1fr)`. Move advanced options to a separate tab before shrinking interactive targets. Show a long list in one scrollable region. Never hide overflow as a substitute for fitting controls.
5. For a modal, let `modal-dialogs.js` coordinate the top layer and visual viewport when the keyboard opens. Test focusing the last field and reaching Apply and Cancel. Restore the initiating control on close.

## Movable tools

- Create the tool once. Use an existing head with a named Close button and wire its close handler. For a reference tool open the dialog with `.show()` so the source remains usable. Register `floatingWindow(el, { key, head, close, label, compact: { cls: 'minimized' }, minWidth, minHeight })` once. Provide styles that hide the body in the chosen compact class. The helper inserts Put away and compact controls before Close. Pass an existing compact button through `compact.button` if it already handles toggling. Use `scroll: true` only when the automatic `.panel-body` wrapper suits the layout.
- Keep a stable storage key per tool. Allow initial CSS placement and saved geometry. Let the manager own subsequent layout. Avoid calling `fit()`, `place()` or `setLarge()` on every tab, keystroke or asynchronous update. A saved user size takes priority over automatic expansion.
- Keep the heading draggable except over controls. Use `min-width: 0` on shrinking titles and selectors and keep buttons from shrinking. Verify all resize edges and corners. Ctrl/⌘ with primary drag moves, secondary drag resizes from the nearest corner. Text inputs keep their editing gestures. Double-click empty heading space for temporary enlargement and restore. Compact keeps the head in place. Put away uses the single shared tray.
- The current reader accounts for UI zoom, permits crossing the command bar and retains a 56px grab area when pushed off an edge. Respect `.pushed`, `.tucked`, `.over-bar`, `--window-floor` and `--window-z`. Use the manager's stack rather than assigning a new high z-index. Test pulling a tucked window back to its original dimensions and bringing one of two overlapping tools to the front.
- In the prefab kit, use `movableWindow` with natural height for compact tools or an explicit initial height for an editor. The kit's `isPhone()` covers widths up to 600px and landscape heights up to 500px. Use its phone layout and check the on-screen keyboard. Reuse shared tray and geometry functions.

## Verification

Run the checks relevant to the surface. Capture actual before/after screenshots with the same data and zoom, inspect them, and report any untested platform.

- At 1280×720 and 1400×900, open each tab with representative data and compare `getBoundingClientRect()` for the window and primary action. After layout settles, allow one CSS pixel of rounding. Check empty, populated, loading, failure and retry states. Verify ordinary controls fit without scrolling. Inspect `scrollHeight - clientHeight` and `scrollWidth - clientWidth` on the panel and ancestors, including clipped containers.
- At 390×844, with larger UI zoom, and in a narrow user-resized desktop window, check for horizontal overflow and inaccessible buttons. Test long labels, keyboard navigation and focus return. Use `elementFromPoint` at each edge control's center to catch an obscuring overlay. Repeat visual checks in light and dark.
- For floating tools, drag, resize, switch tabs, compact, expand, put away, restore, close and reopen. Check position and dimensions after each reversible step. Repeat with a second tool open and with focus dimming. Verify a drag never fires a button action.
- From the repository root, run `node --test apps/reader/floating.test.mjs apps/reader/modal-dialogs.test.mjs apps/reader/quick-menu.test.mjs`. With a built reader and Playwright installed, use the relevant browser flows in `tools/window_keys_e2e.mjs`, `tools/prefab_window_e2e.mjs`, `tools/quick_menu_e2e.mjs` and `tools/tab_menu_e2e.mjs`. Add feature-specific geometry and keyboard assertions to the appropriate flow.
