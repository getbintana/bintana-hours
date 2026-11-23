# Working on bintana-hours

Hours is a Bintana application. The runtime, its libraries and their
documentation live in `../bintana`, `../bintana-docs` and `../bintana-llm`, and
**the rules in `../bintana/AGENTS.md` about the language apply here too**: no
`Intl`, no `Object.keys`, no `setTimeout`, no `async`, `Locale.Text` with a
literal, and a `Date`'s local methods never -- every reading of an instant is
`Zone`'s.

## The rule about this file

When something surprises you, write it down here in the same change: the trap
and the rule that avoids it. The test counts below belong to this document too.

## Commands

```sh
tests/run.sh                         # check 153, ui 88
BINTANA=/other/bintana tests/run.sh  # against another runtime build
HOURS_KEEP=/tmp/x tests/run.sh       # keep the grids the tests paint
../bintana/build/bintana check --strict .
../bintana/build/bintana .           # the window: a real screen, so ask first
```

`tests/run.sh` uses `../bintana/build/bintana` when there is one, else the
`bintana` on `PATH`, and:

- points `XDG_CONFIG_HOME` at a temporary folder, so it never touches the
  person's list;
- sets `LC_ALL=C.UTF-8 LANGUAGE=C`, so the words are the msgids and the
  weekdays English, and `TZ=America/Argentina/Buenos_Aires`, so `Zone.Local`
  is known;
- runs `tests/ui` under `xvfb-run` on Linux, and on Windows (MSYS2) on the
  runtime's private desktop, `win-desktop.exe` beside the binary -- built by
  the runtime's own `tests/run.sh` -- or, without it, on the real screen with a
  sentence saying so.

It reads the machine's tzdata. The expected values are for zones that have not
changed in years (Buenos Aires, New York, Tokyo, Kathmandu, Lord Howe,
Longyearbyen); a test that names a zone that does change should compute what it
expects from `Zone`, not write it down.

No rebuild is needed: everything is `.js`, `.form` and `.po`, read at run time.

## Shape

```
project.btp      the window (startup MainForm), uses dialog
modules/         Readings  Sky  Places  Prefs  Share  Timeline   -- no widget, testable headless
forms/           MainForm  AddForm (.form + .js)
po/es.po         Spanish; msgids in English
icons/           the application's icon
tests/check/     console project: the modules, painting via Drawing.ToPng, and the handler wiring
tests/ui/        window project: MainForm and AddForm driven on xvfb
```

**The `sources` list is repeated** in `project.btp`, `tests/check/project.btp`
(modules only) and `tests/ui/project.btp`, in the same order, which matters:
`Timeline.js` computes `24 * HOUR` at load, and `HOUR` is exported by
`Readings.js`, so Readings comes first. **`tests/run.sh` copies** every
`forms/*.form`, `po`, `app.css` and `icons` into `tests/ui` before each run, so
a new form is picked up by itself; the copies are in `.gitignore`. They are
copies and not symlinks because a symlink arrives on a Windows checkout as a
text file holding the path. Running `tests/ui` by hand needs `tests/run.sh`
once first.

## Design

- **One grid, one painter.** The whole timeline is the `DrawingArea` `Grid`,
  painted by `Timeline.Paint(p, w, h, view)` from a plain description of the
  state (`MainForm.view()`). Nothing else draws, and the tests paint the same
  routine into a PNG with no display.
- **A column is an instant.** The span starts at midnight of the shown day *in
  the reference zone* (`Zone.Instant(ref, day)`) and is that day's length in
  hours, rounded up and never under 24 (`Timeline.Hours`): 25 columns the day
  the reference's clocks go back, so the whole day is on screen; 24 the day
  they go forward, the last being the next day's first. Every row reads the
  same instants in its own clock, so the rows stay aligned and a row's extra
  hours are its own day before or after. `geo.Hours`/`geo.Span` carry it;
  nothing else may assume 24.
- **The cursor is an instant or null** (null is now). `parked` says whether it
  is pinned; a preview follows the pointer, a parked one only the keyboard.
- **The sun, not the clock, colours an hour** (`Sky`), over the zone's
  principal city from `Zone.Info`. A zone with no place (UTC) is judged by its
  local hour.
- **What a row costs is cached** (`Timeline.Facts`, keyed by zone, label,
  span, clock and language), so moving the pointer repaints without asking the
  zone or the sun again.
- **The list is kept by id**, the reference too (`Prefs`), so reordering never
  moves the reference to another city; unknown and repeated ids are dropped on
  load.

## Traps

- **`DrawingArea` has no natural size.** The grid's `Height` is set from the
  row count on every `refresh()`; its width comes from `HAlign: Fill` inside a
  `Scroller` with `Arrangement: Vertical`. Read the width with `Bounds()`.
- **`p.Font` names no family**, so the grid draws in the interface's: a
  partial description is said over the control's font from the runtime's
  font change on (before it, `"Bold 11"` came out serif).
- **`Painter.Text` has no ellipsis.** `fit()` in `Timeline.js` cuts with
  `TextWidth`.
- **The right button's `MouseDown` fires before the `Menu` opens**, so
  `Grid_MouseDown` with button 3 is where the row's menu items are enabled for
  the row under the pointer.
- **A `ListBox` scrolls by itself.** Inside a `Scroller` it is a scrolled
  window in a box and gets its least height: AddForm's list was two rows tall
  in a dialog with room for twenty, seen first on Windows. `tests/ui` asserts
  the list takes most of the dialog.
- **`AskText` refuses an empty answer**, so clearing a label is its own menu
  item.
- **Single letters in the catalogue** ("a", "p" for a.m. and p.m.) go through
  `Locale.Context`, so they cannot collide with another use of the letter.
- **`singleInstance` needs a runtime from `c2703bc` on to pass `check
  --strict`**: before it, the checker called it a key nothing reads.
