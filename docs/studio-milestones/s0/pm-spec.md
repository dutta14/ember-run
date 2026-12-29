# Ember Run — S0 Product Spec: Studio design

[← S0](README.md) · Source of truth for *how*: [`architecture.md`](architecture.md) (mockup layout and rules). Decisions: [`decisions.md`](decisions.md) (1–8, settled). The studio's rules: [STUDIO_ROADMAP.md](../../STUDIO_ROADMAP.md) (what the studio is, the API boundary, layout, the four checks, rows S0–S5) and [D18](../../design/decisions.md). The registry the tuning panel is built from: [M9.97 architecture §4 and §7](../../milestones/m9.97/architecture.md#4-declaring-a-tunable), `src/config/meta.ts`, `src/config/registry.ts`. This doc owns **what must be true of the studio's design and how we prove it**. The designer (`design-spec.md`) owns how it looks; the copywriter (`copy.md`) owns the words.

Roadmap row: [STUDIO_ROADMAP.md, S0](../../STUDIO_ROADMAP.md#rows). S0 designs the shell, the workspace pattern, S1's character workspace, save and undo, the visual language and the copy, as a spec plus clickable static mockups in `studio/mockups/` (`npm run studio:mockups`, port 5181). No app code. **3D only. Desktop only.**

Verification tags (each criterion has at least one):

| Tag | Meaning |
| --- | --- |
| **[Click]** | The owner checks it by clicking the mockups on localhost (S0's exit). S1 re-runs the same criterion against the real studio (S1's "matches the approved S0 mockups"). Simulated parts (live 3D, real save, slow load, server errors) are driven from the mockups' simulation controls (criterion 8) |
| **[S1]** | Only the real studio can prove it (live render, real file write). S0 designs for it; the mockups show the intended result, labelled as simulated. S1's QA maps it to a test |
| **[A11y]** | Checked by the Accessibility Auditor against WCAG 2.1 AA (decision 5), in the mockups now and in S1 later |
| **[Review]** | Doc or diff check in code review |

**Words used in this spec.** *Value*: one registry entry the studio shows (a number, whole number or colour). *Saved value*: what the game's config file holds on disk now. *Live value*: what the studio is showing and the viewport is drawing now. *Unsaved change*: a value whose live value differs from its saved value. *Edit*: one user action that changes live values (one slider drag, one typed entry, one reset, one "discard all"); the unit of undo. *View settings*: animal, state, time, speed, loop, light, tier, camera, compare mode, search and panel layout. View settings are never edits: they are not undone, not saved to config and not counted as changes.

---

## 1. Goal

Let someone who doesn't read code see a character move in the game's real 3D renderer, change how it looks and moves, compare against what's saved, and save the result into the game's config as a normal git diff, safely and without asking an agent.

## 2. Users and their jobs

| User | Job in the studio | Knows | Doesn't know, and must not need to |
| --- | --- | --- | --- |
| **Owner** (Anindya) | Tunes characters by eye before and during M9.99 and M16; reviews what agents changed; tells an agent "nudge `rabbitPose.ears.restNearDeg`" when he wants code changed. Runs `npm run studio` and commits the diff himself | The game deeply; git; TypeScript; the registry and its keys exist; what "provisional range" means | Which config file holds a key (the API hides it); every prefix's meaning |
| **Artist** (future, e.g. the A1–A5 art director or a contracted animator) | Makes an animal's pose, motion and colour read right under fire light and rain; compares before and after; hands the result back for commit | Animation, colour, light, posture; tools like Blender, Figma, Unity | Code, keys, prefixes, git, radians, what "the registry" is. Must never need a key to find or understand a value |
| **Collaborator** (future, e.g. a designer, a playtest lead, a friend helping with review) | Looks at states and lights, tries a change, explains what they'd want; may not save at all | The game as a player | Everything technical; may not know whether their change was kept. Must always see whether anything is unsaved, and that nothing is committed by the studio |

All three run the studio locally on a desktop browser, alone, on a checkout of this repo. Nobody uses it on a phone.

## 3. User stories

1. As an **artist**, I want to pick the rabbit, play its jump slowly, stop on the frame where the ears look wrong and find the ear values by typing "ear", so I can fix the pose without knowing where it lives in code.
2. As an **artist**, I want every value to have a plain name, a sensible range and a unit I understand (degrees, not radians), so I don't guess what a slider does.
3. As an **artist**, I want to see my change live, and the saved version beside it, under fire light and at Low tier, so I know it still reads in the conditions players see.
4. As the **owner**, I want to see every unsaved change in one place, check what will be written before it's written, and save to `src/config/` as a git diff I review and commit, so the studio never changes the game behind my back.
5. As the **owner**, I want undo and redo for every edit, and a one-click reset of one value to its saved value, so trying things is cheap.
6. As the **owner**, I want a save to refuse, and tell me clearly, if the config file changed since the studio loaded it (an agent's commit, a branch switch), so I never overwrite someone else's change without choosing to.
7. As the **owner**, I want to see each value's key on request and copy it, so I can hand a precise instruction to an agent.
8. As a **collaborator**, I want to always know whether anything I touched is unsaved, and to be warned before I lose it, so I can try things without fear.
9. As a **keyboard-only or screen-reader user**, I want every control reachable and named, the timeline and sliders usable from the keyboard, and save status announced, so the tool works without a mouse or sight of the screen.
10. As the **engineer building S2–S5**, I want a fixed workspace pattern with named slots, so a new row adds a picker list, tuning values and presets, not a new layout.
11. As the **owner reviewing S0**, I want to click through every screen and state on localhost, including failures I can't easily cause, so I approve the design before any code exists.

## 4. Acceptance criteria

### 4.A The shell

1. **One window, four zones.** The studio shows a top bar, a workspace switcher, a viewport in the middle, and panels on the left and right of the viewport, with a timeline under the viewport. Zone positions don't change between workspaces or states. **[Click]**
2. **Top bar** holds, left to right: the studio's name; the save state (criterion 61); the unsaved-changes summary button (criterion 62); undo and redo (criteria 73–80); Save… (criterion 64); and a keyboard-shortcuts button (criterion 99). Nothing else is added to the top bar by a workspace. **[Click]**
3. **Workspace switcher** lists the workspaces built so far; in S1 that is only **Characters**, still shown (so its place is learned before S2 adds Cameras). The active workspace is marked by more than colour. Switching keeps all unsaved changes and the undo history (they belong to the session, not the workspace). **[Click]** (the mockups add a second, labelled example workspace for criterion 20)
4. **Side panels collapse.** The left and right panels each collapse to a thin strip and reopen, by mouse and by keyboard (criterion 98). Collapsing never discards anything. The choice is remembered for the next visit. **[Click]**
5. **Window sizes.** At 1440×900 (design size) every zone shows without scrolling the page. At 1280×720 everything still works: panels may scroll internally and may be collapsed to widen the viewport, and no control is cut off or overlapped. At 2560×1440 the extra space goes to the viewport; panel widths and text sizes don't grow past their design maximums. **[Click]** (browser resized to each size)
6. **Below 1280 wide**, the studio keeps working with panels collapsible, and shows one dismissible note that it is designed for 1280×720 or larger. No phone or touch layout exists. **[Click]**
7. **Quiet dark look.** The chrome is neutral dark grey with one accent colour used only for focus, the current selection and the primary action. No saturated colour or gradient sits next to the viewport. The viewport background is a neutral grey chosen so the game's colours read true (design-spec names it). There is no light theme. **[Click]** + **[A11y]**
8. **Mockup simulation controls** (mockups only, never in S1): a clearly separate strip, labelled as part of the mockup, lets the reviewer trigger every simulated state: app loading, animal loading, load failure, save success, save conflict, server unreachable, partial save failure, unknown value at save, undo history at its limit, and first visit vs returning visit. **[Click]**
9. **First visit:** no animal is picked. The viewport shows an empty state inviting the user to pick an animal; the tuning panel and timeline show matching empty states; presets are disabled with a reason. **[Click]**
10. **Returning visit:** the studio reopens on the last animal, state, light, tier, speed, loop setting, compare mode and panel layout (view settings, stored in the browser). Values are always loaded fresh from the game's config, never from the browser. Unsaved changes from a previous visit are not restored (criterion 84 warns before they're lost). **[Click]** (simulated) + **[S1]**
11. **App loading:** while the game's values and the first actor load, the shell is drawn at once with each panel in a loading state that says what is loading; no control that needs loaded data is enabled. If loading takes longer than 15 s, or fails, a load-failure state replaces it: what failed, in plain words, and **Try again**. Retry re-runs the load without a page reload. **[Click]** (simulated) + **[S1]**
12. **Reload and close with unsaved changes** trigger the browser's leave-page warning. With no unsaved changes, there is no warning. **[S1]** (the mockups show the note that S1 adds it)

### 4.B The workspace pattern (S1 fills it; S2–S5 reuse it)

13. **Five named slots.** Every workspace is built from the same slots, always in the same place: **Picker** (top of the left panel: what you're looking at), **List** (rest of the left panel: the states, rigs, captures or parts of the picked thing), **Viewport** (centre, with a **Viewport toolbar** along its top for presets and compare), **Timeline** (under the viewport), **Tuning panel** (right panel). design-spec.md defines each slot's size, header and empty state once. **[Click]** + **[Review]**
14. **A workspace may leave a slot empty** but not move, resize past its limits or replace it; an empty slot shows the slot's standard empty state with a one-line reason (e.g. "Captures don't play over time"). **[Click]** (criterion 20) + **[Review]**
15. **A new layout needs a decision.** A later row that cannot fit the pattern records why in its own `decisions.md` before designing anything else (STUDIO_ROADMAP "Design first"). **[Review]**
16. **Presets** live in the viewport toolbar as named groups of single-choice options (in S1: Light and Quality tier). A workspace may add preset groups to the toolbar; presets are view settings, never edits. **[Click]**
17. **Compare** is one viewport-toolbar control shared by every workspace: off shows one view; on shows panes side by side, each pane labelled, all panes kept in step (same time, state, camera, light and tier). S1 compares **Saved** with **Now** (criterion 53). The pattern allows other pairs: S2 compares camera rigs (up to three panes), S4 compares the procedural model with the authored one. **[Click]** + **[Review]**
18. **The tuning panel component** is the same in every workspace: sections, search, value rows, row states, reset, read-only, out-of-range and provisional marks (section 4.D). A workspace supplies which values appear and how they are grouped, not a new panel. **[Review]**
19. **Save, undo and the unsaved summary** are shell features (section 4.E), shared by every workspace and every value the studio shows. A workspace never adds its own save button. **[Review]**
20. **Pattern proof:** the mockups include one example page for S2 (Cameras), labelled "Example: a later workspace, not built in S1", using the same five slots: Picker = camera rigs, List = animals in shot, Viewport with Compare = three rigs side by side, Timeline = the animals' state playback, Tuning panel = camera values (from the real snapshot if present, else visibly sample). design-spec.md lists, for each of S2–S5, what fills each slot (one table row each). **[Click]** + **[Review]**

### 4.C S1's character workspace: picker, states and timeline

21. **Animal picker** lists Fox, Rabbit, Deer and Owlet, in that order, each with its name and a small silhouette. Exactly one is picked. Each shows a count of its unsaved changes when it has any (criterion 59). **[Click]**
22. **Changing animal** keeps the state if the new animal has it (else the first state), resets time to 0, keeps playing or paused as it was, keeps light, tier, speed, loop and compare, and keeps the search text (re-run against the new animal). The viewport shows the animal's loading state until the actor is built (simulated). **[Click]**
23. **State list** shows the states the API reports for the picked animal, in this order: Run, Jump, Wade, Huddle, Fear, Climb out, Cheer (and Shake dry, after Cheer, once M9.99 adds it; it appears with no studio change). Exactly one is current. The mockups show all seven for every animal. A state the API doesn't report for an animal is not shown (no disabled entries). **[Click]** + **[S1]**
24. **Each state is marked as a loop or a one-shot** (Run, Wade, Huddle and Fear loop; Jump, Climb out and Cheer play once; the API's report wins if it differs), by text or icon, not colour alone. **[Click]**
25. **Changing state** resets time to 0 and keeps playing or paused as it was. **[Click]**
26. **Timeline** shows: play/pause; a scrubber spanning one cycle (loops) or the whole move (one-shots); the current time and the length, in seconds to two decimals (e.g. "0.42 s / 0.80 s"); step back and step forward by one frame (1/60 s); speed; and loop. **[Click]**
27. **Scrubbing** (drag, click on the track, or keyboard) pauses playback and moves the viewport to that time. Releasing does not resume; play does. **[Click]** + **[S1]**
28. **Speed** offers 1×, ½×, ¼× and ⅒× (default 1×). The current speed is visible on the timeline at all times. Speed changes take effect without restarting the state. **[Click]**
29. **Loop on** (default): loops repeat; one-shots restart from 0 after a short hold at the end (design-spec gives the hold). **Loop off:** a loop plays one cycle and stops; a one-shot plays to its end and stops on its last frame. Pressing play when stopped at the end starts again from 0. **[Click]**
30. **Stepping** a frame pauses playback first. Stepping back at 0 stays at 0; stepping forward at the end stays at the end (loop off) or wraps to 0 (loop on). **[Click]**
31. **Viewport camera:** the user can orbit, zoom and reset to the default three-quarter view, by mouse and by keyboard when the viewport has focus (criterion 98). Camera position is shared by both compare panes. Camera presets are S2's, not S1's. **[Click]** (keys and reset are shown; orbit is simulated) + **[S1]**
32. **Viewport placeholder** (mockups only, decision 2): an inline drawing of the stage with the animal's silhouette, the current state, time, light and tier written on it, labelled "Placeholder: the real 3D view arrives in S1". **[Click]**
33. **Reduced motion:** when the system asks for reduced motion, the viewport starts paused on each visit and after each animal or state change (one key or click plays it), and the studio's own UI transitions are removed. The game's animation itself is never altered. **[Click]** (simulated) + **[A11y]**

### 4.D S1's character workspace: the tuning panel

**Which values appear.** The tuning panel in the Characters workspace shows the **look**-group values that affect the picked animal, excluding 2D-only values. It does not show rules (gameplay) values, sound values, UI values, or look values that affect no S1 animal (fire, trees, terrain, sky, camera, quality-tier budgets). Why: S1 is about how an animal looks and moves. Rules values (e.g. `fox.RUN_SPEED`, owlet timings) change gameplay and seeded runs, which a single animal on a stage can't show and which need play and the game's pinned tests to judge. Sound can't be judged in a silent viewport. The rest belong to later workspaces (cameras S2, fire and ground S5).

**How values are grouped (refines the row's "grouped by key prefix").** Keys are not grouped by animal: the rabbit's 48 look values sit in 14 prefixes, the fox's 245 in more than 30. Grouping by prefix would scatter one animal across dozens of sections named in engineer shorthand. So the primary grouping is **by animal** (the picker), then by **section**, then by **body part**; the prefix becomes secondary detail. Sections, in this order:

| Section | Holds | Example keys |
| --- | --- | --- |
| **Pose** | Shape, proportions and rest pose | `rabbitPose.ears.restNearDeg`, `foxSkeleton.*` |
| **Movement** | How the animal moves: gait, hop, air, fold, sway, per-state motion | `followerMotion.rabbit.*`, `actorArt.MOTION.air.rabbit.*`, `foxAnim.update.*` |
| **Colour** | Coat and feature colours | `rabbitColors.*`, `foxColors.*`, `palette.FIXED.*` |
| **Effects** | Outline, trail, splashes and other effects drawn with the animal | `actorArt.OUTLINE.*`, `foxTrailFx.update.*` |

Within a section, values sit under body-part headings (Head, Ears, Body, Legs, Tail, Wings, Whole animal) where the part is known; values with no part sit under "Whole animal". Values the grouping data doesn't place yet sit in a final **Other** section, never hidden. The registry carries none of this today (no animal, section or part on an entry); S1 must add it (Open question 1).

34. **Sections** appear in the order above, each with its name and value count, collapsed by default except on a search. Open/closed state is remembered per animal. Empty sections are not shown. **[Click]**
35. **Counts at real scale.** The panel header shows the number of values for the picked animal (from the snapshot, decision 4). The mockups show the snapshot's real counts and real labels for all four animals, including machine-made ones, so the design is judged against the real problem. **[Click]**
36. **Arrange by config name** (secondary): a panel option switches the grouping to sections named by key prefix (e.g. `rabbitPose.ears`), sorted by prefix, for the owner working with an agent. It shows the same values; switching back restores the part grouping. It is remembered as a view setting. **[Click]**
37. **Value row** shows: the label; the live value with its unit; a control suited to the kind (criteria 38–40); and, on request, the key with a copy button and the registry's note. Labels up to 54 characters and keys up to 53 wrap within the row and are never cut off without the full text being available on hover, focus and to screen readers. **[Click]** + **[A11y]**
38. **Number values** have a slider over the range and a number field. The slider snaps to the entry's step (or a default step design-spec gives when none is set). Dragging updates the live value and the viewport continuously, without waiting for release. Arrow keys move by one step, Shift+arrow by ten steps, Home/End to the range ends. **[Click]** + **[S1]** (continuous update at the frame rate)
39. **Whole-number values** (`int`) behave like numbers with a step of 1 and accept only whole numbers. **[Click]**
40. **Colour values** (309 in the registry, no range) show a swatch, a hex field and a colour picker. The hex field accepts `#RRGGBB`, `RRGGBB` and `#RGB` (any case) and shows the value as `#RRGGBB`. No alpha. **[Click]**
41. **Units shown are an artist's units.** Angles stored in radians are shown and typed in degrees, to 0.1°, and saved in radians. Seconds show as "s", metres as "m". The rule applies where the registry marks the unit; labels must not repeat the unit (e.g. no "(rad)" in a label). **[Click]** + **[S1]** (Open question 2 covers marking units)
42. **Typed entry** commits on Enter or leaving the field, and Escape restores the value from before typing. Invalid input (empty, not a number, not finite, a decimal comma, a fraction for a whole number, a bad hex code) is not applied: the field keeps the text, shows an inline error saying what is accepted, and the live value is unchanged. **[Click]**
43. **Provisional ranges.** Every range today is a first guess (M9.97's rule, not judged by eye). The panel says so once, in a short note at its top, and each row with a provisional range carries a small mark explained by that note and announced to screen readers. When a range is later confirmed (`provisional: false`), its mark disappears with no design change. **[Click]** + **[A11y]**
44. **Out of range.** The slider covers only the range. A typed value outside a provisional range is accepted, applied live, and flagged on its row ("outside the usual range") by icon and text, not colour alone, with the range shown. The flag also appears in the unsaved summary and the save preview. A saved value already outside its range (e.g. an agent's edit) is flagged the same way on load. **[Click]**
45. **Read-only values** (`tunable: false`) show their value, a lock mark and the registry's note in plain words, with no slider or field. They can be found by search and their key copied, but never edited, reset or saved. **[Click]**
46. **Shared values.** A value that affects more than one S1 animal (e.g. an outline or palette value) appears under each animal it affects, marked "Also changes: Deer, Owlet" (the other animals, by name). Editing it anywhere is one change to one value: it shows as changed under every animal it affects and once in the unsaved summary. **[Click]**
47. **Changed rows** show an unsaved mark (icon plus text for screen readers) and the saved value beside the live one. The mark clears when the live value equals the saved value again, by any route (undo, reset, typing the saved value back, or dragging back to it). **[Click]**
48. **Reset one value** to its saved value is a row action, shown only on changed rows. It is one edit (undoable). **[Click]**
49. **Changed only** filter: a panel toggle shows only changed rows for the picked animal; with none, it shows the empty state "No changes for this animal yet" and how to turn the filter off. **[Click]**
50. **Search** matches label, key and prefix, case-insensitive, by substring, against the picked animal's values in the current grouping. Results stay in their sections, which open to show them, with match counts per section and in total ("4 of 48"). Typing updates results as you type, with no visible delay on the fox's 245 values. Escape in the search field clears it. **[Click]** + **[S1]** (under 100 ms)
51. **Search with no results** says so, repeats the search text, offers to clear it, and when other animals have matches lists them with counts as links ("Deer has 3"), which switch the picker. 2D-only values never match (they are not in the studio at all). **[Click]**
52. **Panel states** each exist and are distinct: empty (no animal picked), loading (skeleton rows, simulated), loaded, searched with results, searched with no results, changed-only with none, an animal whose values all sit in **Other** (simulated), and load failure with **Try again**. **[Click]**

### 4.D2 S1's character workspace: presets and compare

53. **Compare** (criterion 17) in S1 shows **Saved** (left) and **Now** (right): the left pane draws the animal with saved values, the right with live values, both at the same state, time, speed, camera, light and tier, playing in step. With no unsaved changes for the picked animal, the panes still show, with a note that they match. Turning it off returns to one pane showing **Now**. The setting is remembered. **[Click]** (two placeholders with their labels) + **[S1]**
54. At **1280×720 with compare on**, both panes show the whole animal; the studio may suggest collapsing a side panel but never collapses one itself. **[Click]**
55. **Light presets:** Calm (default), Fire-lit, Rain and Night, single choice, in the viewport toolbar. Changing light keeps state, time and playback, and applies to every compare pane. **[Click]** + **[S1]**
56. **Quality tier presets:** High (default), Medium, Low, single choice, beside the light presets. Same rules as light. Tier changes what the viewport draws, never any value. **[Click]** + **[S1]**
57. **Every animal plays every state under every light at every tier** (S1's exit). The mockups name the combination on the placeholder for any choice. **[Click]** + **[S1]**

### 4.E Save and undo

**Live vs saved.** A slider changes the live value at once: the viewport draws it and the studio counts it as an unsaved change. Nothing is written to disk until the user confirms the save preview. Saving writes only the changed values, each into the config file that holds it, through the API; the studio never sees or chooses file paths. Nothing is committed: saved changes appear as a normal git diff for the owner to review and commit.

58. **Unsaved changes show at every level:** the row (criterion 47), the section count, the body-part heading, the animal picker (criterion 21), the workspace switcher, and the top bar (criteria 61–62). Each level shows a count or a mark, and none relies on colour alone. **[Click]**
59. **Counting:** the count is the number of values whose live value differs from saved, not the number of edits. Dragging one slider five times is one change. A shared value is one change, counted under each animal it affects but once in the total. **[Click]**
60. **Equal means equal:** a live value counts as unchanged when it matches the saved value within floating-point noise (1e-9), so dragging away and back clears the mark. **[Click]** + **[S1]**
61. **Save state** in the top bar is always one of: **All saved**; **N unsaved changes**; **Saving…**; **Saved** (for 4 s after a save, then "All saved"); **Save failed** (until the next save or until resolved). It is announced to screen readers when it changes (criterion 103). **[Click]**
62. **Unsaved summary:** the top-bar button opens a list of every unsaved change in the session, grouped by animal (a shared value under a "Shared" heading), each showing label, saved → live value with units, and an out-of-range flag where it applies. Each item has **Show** (picks that animal, opens its section and focuses the row) and **Reset**. The list ends with **Save…** and **Discard all**. With no changes the button reads "All saved" and opens an empty state. **[Click]**
63. **Discard all** asks for confirmation, naming the number of changes, then resets every unsaved value to saved as one edit, which undo restores. **[Click]**
64. **Save…** (button, or Ctrl/⌘+S anywhere, including in a field) opens the **save preview**; it never writes directly. With no unsaved changes the button is disabled with its reason and the shortcut shows a brief "Nothing to save". **[Click]**
65. **Save preview** is a dialog listing every change to be written: animal(s), label, saved → new value with units, out-of-range flags, and read-only values never (they can't change). It states plainly that saving changes the game's files on this computer and commits nothing. A secondary **Show the code change** disclosure shows, per value, the key and the before and after text the API reports (Open question 3). Actions: **Save N changes** (primary) and **Keep editing** (closes, nothing written). **[Click]**
66. **While saving**, the save state reads "Saving…", the dialog's actions are disabled, and edits are blocked until it finishes (no change can slip in between check and write). **[Click]** (simulated)
67. **Save success:** the dialog closes; every saved value becomes the new saved value; all unsaved marks clear; the Saved pane of compare now matches Now; save state reads "Saved"; a short message confirms how many values were saved and that they are now uncommitted changes in the game's files. Undo history is kept (criterion 79). The studio does not reload, and the view (animal, state, time, scroll, focus) is unchanged. **[Click]** + **[S1]**
68. **Save conflict (file changed on disk since load).** If any value's saved value on disk differs from the saved value the studio loaded (an agent's edit, a branch switch, a second studio tab), **nothing is written**. The dialog switches to a conflict view listing each such value: label, the value the studio loaded, the value now on disk, and your live value. Per value the user picks **Keep mine** or **Use the file's**; **Use the file's for all** and **Keep mine for all** are offered. After choosing, the dialog returns to the preview with updated values for a fresh confirm. Values with no conflict are unaffected. **[Click]** (simulated) + **[S1]**
69. **Server unreachable** (the studio's local server stopped): nothing is written; the dialog shows that the studio couldn't reach its server, that all changes are still here and unsaved, and **Try again**. For the owner, a secondary detail names the likely fix (`npm run studio` stopped). Save state reads "Save failed". **[Click]** (simulated)
70. **Unknown value at save** (a key the game no longer has, e.g. renamed by a later milestone): nothing is written; the dialog lists the values that no longer exist and offers to discard those changes and save the rest. **[Click]** (simulated)
71. **Partial write failure** (some files written, one failed, e.g. permissions): the dialog says which values were saved and which weren't; saved ones become saved, failed ones stay unsaved with **Try again**. **[Click]** (simulated) + **[S1]**
72. **What a save writes** (S1): one number literal per changed value, in place, in the file the API locates; number values as the shortest decimal that reads back exactly (no float noise like `0.30000000000000004`), snapped to the step when set by slider; colours as `0xRRGGBB` matching the file's style; nothing else in the file changes. Saving a value equal to what's on disk writes nothing. The game reads the new value (check 4). **[S1]**
73. **Undo and redo** exist as top-bar buttons and as Ctrl/⌘+Z and Ctrl/⌘+Shift+Z (and Ctrl+Y on Windows). **[Click]**
74. **One edit, one step:** a whole slider drag (from press to release), a keyboard nudge burst on one row (consecutive arrow presses within 1 s), a committed typed entry, a reset, and Discard all are each one undo step. View settings are never undo steps. **[Click]**
75. **Undo names what it undoes:** the buttons' tooltips and accessible names include the next step ("Undo: Rabbit ear angle at rest, near ear"). After undo or redo, a short message names the value and animal; if it's on another animal, the message has **Show**, and the view does not jump by itself. **[Click]**
76. **Undo at its limit:** with nothing to undo, Undo is disabled with tooltip "Nothing to undo" and the shortcut does nothing (no error). Same for Redo. **[Click]**
77. **New edit clears redo:** after undoing, any new edit empties the redo list. **[Click]**
78. **History length:** the last 100 steps are kept; at 101, the oldest drops silently. The mockups show the 100th undo leaving Undo disabled. **[Click]** (simulated)
79. **Undo across save:** history survives a save. Undoing a saved edit makes the value differ from saved again, so it becomes an unsaved change. **[Click]**
80. **Undo during text entry:** while a field is being edited, Ctrl/⌘+Z undoes text in the field (the browser's own); once committed, it undoes the edit. **[Click]**
81. **Edits blocked while saving** (criterion 66) also block undo and redo. **[Click]**
82. **Changes are kept while switching** animal, state, preset, compare, grouping, filter and workspace. **[Click]**
83. **No auto-save, no auto-commit.** The studio never saves without the preview's confirm and never runs git. **[Click]** + **[S1]** + **[Review]**
84. **Losing work is always warned** (criterion 12); nothing else discards unsaved changes except Discard all and Reset, both undoable. **[S1]**

### 4.F Visual language and accessibility

85. **Type:** one sans-serif family for UI and one monospace for keys and numbers; a modular scale with at most five sizes; body text at least 13 px at 1440×900; numbers in tabular figures so values don't jump while dragging. **[Click]** + **[Review]**
86. **Spacing** follows one base unit (design-spec names it); `tokens.css` holds every type, spacing, colour, radius and focus token, and the mockups use no raw values outside it. S1's styles use the same token names. **[Review]**
87. **Colour roles** are named, not ad hoc: surfaces (3 levels), text (primary, secondary, disabled), accent, focus, and the status roles unsaved, out of range, error, success, read-only. Status roles are never the only signal (icon or text too). **[Click]** + **[A11y]**
88. **Contrast:** text meets 4.5:1 (3:1 for 18.66 px bold or 24 px and larger) on its surface; UI component boundaries, slider tracks and thumbs, and focus indicators meet 3:1 against neighbours. Disabled controls are exempt but stay readable. **[A11y]** (WCAG 1.4.3, 1.4.11)
89. **Focus is always visible** with one consistent indicator that meets 3:1 and is never hidden by a panel edge, including inside the viewport and on slider thumbs. **[A11y]** (2.4.7)
90. **Targets** are at least 24×24 px with spacing, with 44×44 px for the most-used actions (play, save, undo, redo, picker items). **[A11y]**
91. **Text zoom:** at browser zoom 200% on a 2560×1440 screen, and at 1440×900 with panels scrolling, all content and functions remain reachable (2D-layout tool exception to reflow, WCAG 1.4.10, applies to the viewport and timeline). **[A11y]** (1.4.4)
92. **Motion in the UI** (panel open, toasts, dialog) is 150–300 ms and removed under reduced motion (criterion 33). Nothing flashes more than three times a second. **[A11y]** (2.3.1)
93. **Landmarks and names:** the top bar is a banner, the workspace switcher a nav, each panel a labelled region, dialogs are modal with a name; every control has an accessible name; the viewport has a name that includes animal, state, light and tier. **[A11y]** (1.3.1, 4.1.2)
94. **Sliders** expose role, min, max, value and a value text with the unit ("12.0 degrees"), and their out-of-range, provisional, read-only and changed states in their description. **[A11y]**
95. **Dialogs** (save preview, conflict, discard confirm, shortcuts) trap focus, close on Escape (Escape in "Saving…" does nothing), and return focus to the control that opened them. **[A11y]** (2.4.3)

### 4.G Keyboard-only use

96. **Every action is reachable by keyboard** in a fixed tab order: top bar → workspace switcher → picker → list → viewport toolbar → viewport → timeline → tuning panel. No keyboard trap outside dialogs. **[Click]** + **[A11y]** (2.1.1, 2.1.2)
97. **F6 / Shift+F6** move focus between zones (top bar, left panel, viewport, timeline, right panel), as desktop tools do. **[Click]**
98. **Shortcuts** (single keys work only when focus is not in a text field; modifier shortcuts work everywhere): Space play/pause; , and . step a frame back/forward; [ and ] slower/faster; L loop; C compare; / focus search; arrow keys orbit and +/− zoom and 0 reset view when the viewport has focus; Ctrl/⌘+Z undo; Ctrl/⌘+Shift+Z redo; Ctrl/⌘+S save preview; Ctrl/⌘+\ collapse/expand the side panels; ? shortcuts sheet. Single-key shortcuts can be turned off (WCAG 2.1.4). Shortcuts show ⌘ on macOS and Ctrl elsewhere. **[Click]** + **[A11y]**
99. **Shortcuts sheet** lists every shortcut by zone, opens from the top bar or ?, and is a dialog (criterion 95). **[Click]**
100. **Picker, list and preset groups** are single-choice groups: arrow keys move the choice, Tab leaves the group. **[Click]** + **[A11y]**
101. **Sections** expand and collapse with Enter/Space on their heading; **row actions** (reset, show key, copy key) are reachable by Tab within the row. **[Click]**
102. **Keyboard-only walk-through:** with no mouse, a user can pick the rabbit, play Jump at ¼×, stop on a frame, search "ear", change a value, turn compare on, undo and redo, open the save preview and save. The mockups support this exact path. **[Click]** + **[A11y]**

### 4.H Screen readers and messages

103. **Announcements** (one polite live region): save state changes, undo/redo results, search result counts (after typing pauses), animal and state changes, load and save failures (assertive for failures). No announcement fires on every frame of a slider drag; the slider's own value text covers that. **[A11y]** (4.1.3)
104. **Messages** (toasts) stay at least 6 s, pause on hover and focus, can be dismissed, and never hold the only way to act (every **Show** or **Try again** in a toast is also reachable elsewhere). **[Click]** + **[A11y]** (2.2.1)

### 4.I Copy (for an artist, not an engineer)

105. **Primary text uses no engineer words:** no "registry", "key", "prefix", "config", "module", "literal", "HMR", "provisional", "tunable" or "commit" outside the secondary details (key, note, code change, owner-facing fix hints). "Saved" means "in the game's files on this computer". **[Review]** + **[Click]**
106. **Every string the studio shows lives in `copy.md`**, keyed, including empty, loading, error and success states; the mockups use those strings word for word. **[Review]**
107. **Labels in the Characters workspace are plain** in S1: no label contains `#` plus a number, camelCase, an abbreviation like "dpr" or "w", a repeated animal name under that animal's heading, or a unit in brackets. S0's mockups show today's machine labels honestly (decision 4); S1 replaces them for every value its workspace shows (Open question 2). **[Review]** + **[S1]**
108. **Errors say what happened, what wasn't lost, and what to do next,** in that order, in at most two short sentences, with one primary action. **[Review]**

### 4.J Mockup rules (S0 only)

109. Every screen, state and flow in section 8 is reachable from the mockups' contents page (`index.html`) in at most two clicks. **[Click]**
110. The mockups import nothing from `src/` or `node_modules/`, add no dependency, contain no images in git, and leave both player bundles unchanged (architecture.md §2). **[Review]**
111. Everything simulated (live 3D, save, loading delays, failures) is labelled as simulated where it appears. **[Click]**

## 5. Content spec

The copywriter writes every string in `copy.md`, keyed; this section lists the slots and their limits. **Tone:** plain words, sentence case, short sentences, calm, no exclamation marks, no blame ("couldn't reach", not "you broke"), no marketing tone. Second person where it helps. Numbers as digits. British or American spelling: match the repo (British: "colour").

| Slot | Constraint |
| --- | --- |
| Studio name (top bar) | ≤ 20 characters |
| Workspace names | ≤ 16 each; S1: Characters. Later: Cameras, Captures, Assets, Fire and ground (S2–S5), for the pattern page |
| Save states (criterion 61) | 5 strings, each ≤ 22 characters, with N as a number; singular and plural forms |
| Top-bar buttons and tooltips | Labels ≤ 12; tooltips ≤ 60, including shortcut |
| Undo/redo tooltip | "Undo: {label}" form, total ≤ 80 (labels may be 54) |
| Animal names | Fox, Rabbit, Deer, Owlet (fixed) |
| State names | Run, Jump, Wade, Huddle, Fear, Climb out, Cheer, Shake dry (fixed); loop and one-shot marks ≤ 10 each |
| Timeline labels | Play, Pause, step back, step forward, speed, loop; accessible names ≤ 30 |
| Preset group names and options | Light: Calm, Fire-lit, Rain, Night (fixed). Quality: High, Medium, Low (fixed). Group names ≤ 14 |
| Compare | Control ≤ 12; pane labels ≤ 8 (Saved, Now); "panes match" note ≤ 60 |
| Section names | Pose, Movement, Colour, Effects, Other (≤ 12; copywriter may improve) |
| Body-part headings | Head, Ears, Body, Legs, Tail, Wings, Whole animal (≤ 14) |
| Value labels | ≤ 54 (registry maximum); rules in criterion 107. The copywriter writes the label rules and 20 worked examples from the snapshot; S1 applies them |
| Row marks | Provisional, out of range, read-only, unsaved, shared ("Also changes: …"): each ≤ 30 visible, with a longer accessible description ≤ 120 |
| Provisional note (panel top) | ≤ 140: what a provisional range is, in artist words |
| Panel footer | ≤ 100: what isn't tuned here (gameplay, sound, other workspaces) |
| Inline input errors | One per kind: number, whole number, hex colour, empty; each ≤ 60 |
| Empty states | First visit (viewport, panel, timeline), no search results (with other-animal links), changed-only with none, unsaved summary with none, all-in-Other: title ≤ 40, body ≤ 120, action ≤ 20 |
| Loading states | App, animal, panel: ≤ 40 each, saying what is loading |
| Load failure | Title ≤ 40, body ≤ 160, action "Try again" (or better, ≤ 20) |
| Save preview | Title ≤ 40; intro ≤ 160 (writes the game's files on this computer, commits nothing); "Show the code change" ≤ 30; actions ≤ 24 with N |
| Save success | ≤ 90, with N and a note it's uncommitted |
| Save conflict | Title ≤ 40; intro ≤ 200; column labels ≤ 20; per-row and for-all actions ≤ 24 |
| Server unreachable, unknown value, partial failure | Title ≤ 40, body ≤ 160 per criterion 108; owner fix hint ≤ 100 |
| Discard all confirm | Title ≤ 40, body ≤ 120 with N, actions ≤ 20 |
| Leave-page warning | Browser-controlled; nothing to write |
| Narrow-window note | ≤ 100 |
| Viewport placeholder (mockups) | Fixed: "Placeholder: the real 3D view arrives in S1" |
| Mockup simulation strip | Labels ≤ 30, prefixed so they can't be mistaken for studio UI |
| Shortcuts sheet | Zone headings ≤ 20; descriptions ≤ 50 |
| Screen-reader announcements | One per event in criterion 103, ≤ 100 |
| Pattern example page (S2) | Banner ≤ 80: "Example: a later workspace, not built in S1" |

## 6. Edge cases

| Case | Required behaviour |
| --- | --- |
| First visit, nothing picked | Empty states (criterion 9); presets disabled with reason |
| Returning visit, last animal or state no longer exists | Fall back to Fox, Run; no error shown |
| App or actor load fails or exceeds 15 s | Load-failure state with Try again (criterion 11) |
| Fox's 245 values | Sections collapsed by default; search under 100 ms (criteria 34, 50) |
| Label 54 or key 53 characters | Wraps; full text on hover, focus and to screen readers (criterion 37) |
| Machine-made label in the mockups ("Motion air rabbit pitch #3") | Shown as is in S0, with key on request; S1 replaces (criterion 107) |
| Search text matches only 2D-only keys, or "2d" | No results; 2D values aren't in the studio |
| Search matches only another animal | No-results state with links to that animal (criterion 51) |
| Value with no grouping data | Shown under Other (never hidden) |
| Shared value edited from Rabbit, viewed from Deer | Changed mark under both; one item in summary under "Shared" (criterion 46) |
| Read-only value | Lock, note, no control; findable; never in save (criterion 45) |
| Typed value outside a provisional range | Applied, flagged on row, summary and preview (criterion 44) |
| Saved value already outside its range on load | Flagged the same way, without being a change |
| Value with no range but not a colour | Number field only, no slider; design-spec defines the row |
| Negative range (mirrored, e.g. −0.28 to −0.07) | Slider runs min to max left to right; field accepts the minus sign |
| Range where min equals max | Field only, no slider |
| Invalid typed input | Not applied; inline error; Escape restores (criterion 42) |
| Value dragged away and back | Mark clears (criterion 60) |
| Same value edited many times | One change, many undo steps (criteria 59, 74) |
| Undo of a change on another animal | Applied; message names it with Show; view doesn't jump (criterion 75) |
| 101st undo step | Oldest dropped silently (criterion 78) |
| Undo after save | Becomes an unsaved change again (criterion 79) |
| Ctrl/⌘+S with nothing to save | "Nothing to save"; no dialog (criterion 64) |
| Ctrl/⌘+Z while typing in a field | Undoes the text, not an edit (criterion 80) |
| Save while the file changed on disk | Nothing written; conflict view (criterion 68) |
| Two studio tabs, both edit and save the same value | The second save hits the conflict view |
| Branch switch or agent commit while the studio is open | Saved values in the studio may be stale; caught at save (criterion 68). S1 may also refresh untouched values when the API reports a file change (Open question 4) |
| Server stopped mid-session | Save fails, nothing lost (criterion 69) |
| Key renamed or removed by a later milestone | Unknown-value view at save (criterion 70) |
| Some files written, one failed | Partial-failure view (criterion 71) |
| Saving a value equal to what's on disk | Nothing written for it |
| The game's dev server (`npm run dev`) is also running | Saving updates the game through its own reload, as intended; the studio itself doesn't reload (criterion 67) |
| Reload or close with unsaved changes | Browser warning (criterion 12) |
| Window narrower than 1280 | Note; panels collapsible; no phone layout (criterion 6) |
| Compare on at 1280×720 | Both panes show the whole animal (criterion 54) |
| Compare on with no changes | Both panes, "they match" note (criterion 53) |
| Loop off at the end of a one-shot, then Play | Restarts from 0 (criterion 29) |
| Step back at 0, step forward at the end | Clamp, or wrap with loop on (criterion 30) |
| Reduced motion set | Viewport starts paused; UI transitions removed (criterion 33) |
| Single-key shortcut while typing in search | Types the character; doesn't trigger (criterion 98) |
| Escape during "Saving…" | Ignored until the save finishes (criterion 95) |
| Shake dry not yet in the game | Not listed; appears when the API reports it (criterion 23) |

## 7. Out of scope

| Item | Why |
| --- | --- |
| Any studio app code, `src/studio-api/`, the four checks, any change under `src/` | S1 builds them; S0 is design only (README scope) |
| 2D viewport, 2D/3D toggle, 2D panels, 2D-only values | 3D only (owner, 2026-12-28); M9.975 deletes the 2D renderer, so 2D tuning would be lost |
| Phone, tablet and touch layouts | Desktop only; phone checks use the game itself (S0 row) |
| A light theme | A quiet dark tool look keeps the game's colours reading true; one theme halves the design and test work |
| Multi-user editing, accounts, sharing a session, a hosted studio | One person, one local checkout; the studio never ships |
| Git from the studio (commit, branch, stash, push) | Saving edits files only; the owner reviews and commits (D18) |
| Auto-save, or keeping unsaved changes across reloads | Saved means on disk and reviewed; a leave-page warning is enough for one user (criterion 12) |
| Saving only some of the unsaved changes | Reset what you don't want, then save; one save path is simpler to make safe |
| Rules (gameplay), sound and UI values in the Characters workspace | Look and motion only; gameplay needs play and pinned tests; sound needs a listening workspace (section 4.D) |
| Light, camera, fire, terrain and tier-budget values | Later workspaces: cameras S2, fire and ground S5 |
| Camera presets in the viewport | S2 |
| Editing the light presets themselves | Presets are fixed views in S1; tuning light is S5's |
| Confirming ranges (turning provisional off) | Needs the owner's eye on each value; S1 and later rows do it as values are judged |
| Hard limits beyond the range (e.g. alpha above 1 refused) | The registry has no such field yet; out-of-range is flagged and undoable (Open question 5) |
| Keyframe animation, curve editors, authoring new states | The studio tunes numbers the game already reads; new motion is code (M9.99) or authored assets (M16) |
| History panel, named snapshots, sharing presets of values | Undo/redo and git cover S1's needs |
| Analytics or telemetry in the studio | A private local tool; nothing to learn that the owner can't say |
| Localisation | One user language (English) |
| Pixel-exact match between mockups and S1 | Mockups judge layout, states, flows and copy; tokens carry the exact values (architecture.md §2) |

## 8. Mockup coverage list (the owner's click-through checklist)

Each item is one page or one state reachable from `index.html` (criterion 109). Default context unless stated: 1440×900, Characters, Rabbit, Run, Calm, High, 1×, loop on, compare off.

**Shell**
- [ ] S-1 Contents page: every item below, linked, with one line on what to check
- [ ] S-2 Shell, first visit (nothing picked): empty viewport, panel and timeline; presets disabled
- [ ] S-3 Shell, app loading; then app load failure with Try again
- [ ] S-4 Shell, returning visit, restored to Rabbit, Jump, Fire-lit, Low, compare on
- [ ] S-5 Side panels collapsed (left, right, both) and reopened
- [ ] S-6 Same default screen at 1280×720, 1440×900 and 2560×1440; narrow-window note below 1280
- [ ] S-7 Workspace switcher with Characters only, and with the example Cameras workspace
- [ ] S-8 Mockup simulation strip with every trigger (criterion 8)

**Workspace pattern**
- [ ] P-1 Slot map: the five slots outlined and named on the Characters workspace
- [ ] P-2 Example S2 Cameras workspace in the same slots, compare with three panes
- [ ] P-3 A slot's standard empty state (e.g. Timeline empty, with reason)

**Characters: picker, states, timeline, viewport**
- [ ] C-1 Each animal picked (Fox, Rabbit, Deer, Owlet), with real counts
- [ ] C-2 Animal loading (viewport and panel)
- [ ] C-3 Each of the seven states current; loop vs one-shot marks
- [ ] C-4 Playing, paused, scrubbing (paused), stepped one frame
- [ ] C-5 Each speed (1×, ½×, ¼×, ⅒×)
- [ ] C-6 Loop on and off; a one-shot stopped on its last frame
- [ ] C-7 Viewport focused, with orbit/zoom/reset keys shown
- [ ] C-8 Reduced-motion start (paused)
- [ ] C-9 Each light preset and each tier, named on the placeholder

**Characters: tuning panel**
- [ ] T-1 Sections collapsed with counts; one section open with body-part headings
- [ ] T-2 Fox with its largest section open (scale check)
- [ ] T-3 Arrange by config name on, then off
- [ ] T-4 Row: number, whole number, colour (picker open), no-range number, read-only (with note), shared value (Also changes)
- [ ] T-5 Row with key and note shown, key copied (confirmation)
- [ ] T-6 Provisional note and row mark
- [ ] T-7 Slider dragged (live), keyboard nudged, value typed
- [ ] T-8 Each inline input error (number, whole number, hex, empty)
- [ ] T-9 Value typed outside its range (flagged); saved value already out of range on load
- [ ] T-10 Changed row with saved value beside it; reset to saved
- [ ] T-11 Changed only, with results and with none
- [ ] T-12 Search with results ("ear"), no results with other-animal links, a 2D key with no results, cleared with Escape
- [ ] T-13 Panel loading (skeleton), panel load failure, all values in Other
- [ ] T-14 Panel footer: what isn't tuned here

**Compare and presets**
- [ ] V-1 Compare on with changes (Saved vs Now), and on with none ("they match")
- [ ] V-2 Compare on at 1280×720
- [ ] V-3 Compare off

**Save and undo**
- [ ] U-1 Unsaved marks at every level (row, section, part, picker, switcher, top bar) with 3 changes across 2 animals and 1 shared value
- [ ] U-2 Unsaved summary open, with Show and Reset; summary empty ("All saved")
- [ ] U-3 Discard all confirm, then undo restoring the changes
- [ ] U-4 Undo and redo with named tooltips; message with Show for another animal
- [ ] U-5 Undo at limit (nothing to undo), redo at limit, redo cleared by a new edit, 100-step limit reached
- [ ] U-6 Save preview, with out-of-range flag and "Show the code change" open
- [ ] U-7 Saving… (controls disabled)
- [ ] U-8 Save success (marks cleared, "Saved", message)
- [ ] U-9 Save conflict: per-value choice, for-all choice, back to preview
- [ ] U-10 Server unreachable, with Try again
- [ ] U-11 Unknown value at save
- [ ] U-12 Partial save failure
- [ ] U-13 Ctrl/⌘+S with nothing to save
- [ ] U-14 Undo after save (value becomes unsaved again)
- [ ] U-15 Leave-page warning (noted as S1-only)

**Keyboard and accessibility**
- [ ] K-1 Shortcuts sheet; single-key shortcuts turned off
- [ ] K-2 Focus visible on every control type (picker, list, toolbar, viewport, timeline, slider thumb, row action, dialog)
- [ ] K-3 The keyboard-only walk-through of criterion 102, end to end
- [ ] K-4 F6 moving between zones
- [ ] K-5 Toast with Show, focused and paused

## 9. Open questions for the Architect

1. **Where does the grouping data live (animal, section, body part, shared)?** The registry has none. **Default:** S1 adds a game-owned map behind the API door (`src/studio-api/`, e.g. rules by prefix and path pattern), and `tunables()` returns each entry with `animals`, `section` and `part`. A test (beside check 3) fails if a look key that a S1 animal's code reads is not placed, or a rule matches no key. Meta files stay unchanged. The Architect records "grouped by animal, section and part; prefix secondary" as an S0 decision refining the row's "grouped by key prefix".
2. **Who writes plain labels and marks units for the ~465 values the Characters workspace shows, and when?** **Default:** S1 does it in the `.meta.ts` files, following copy.md's label rules, and sets `unit` (including `rad`) where missing; a test fails on a label in that set matching the machine pattern (criterion 107). If that is too much for S1 (which blocks M9.99), a small pre-S1 labelling pass goes first.
3. **What does the save preview's "Show the code change" show, given the studio never sees file paths?** **Default:** the API offers a dry-run save that returns, per key, opaque before/after text (file and line included); the studio displays it without parsing it, so the boundary holds. If the Architect rejects that, the disclosure shows key, old and new value only.
4. **How does save detect a conflict, and does the studio learn of disk changes before saving?** **Default:** the studio sends each key's loaded saved value with the new one; `save.node.ts` checks every key against the literal now on disk and writes nothing if any differ (all-or-nothing check, then writes). The studio's own Vite server does not hot-reload the page when config files change. Refreshing untouched values on an external change is optional in S1.
5. **Should some values have hard limits (refused, not just flagged)?** **Default:** no new field in S1; any finite number is accepted and flagged when out of range, since every edit is undoable and nothing is saved without preview. Revisit when ranges stop being provisional.
