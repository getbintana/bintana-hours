# Hours

Time zones side by side on one shared timeline, so a glance says who is
asleep, who is at work, and what an hour of your day is everywhere else. A
[Bintana](https://github.com/getbintana/bintana) application, and a sibling of
that tree rather than part of it.

![Hours](docs/hours.png)

Each row is a place, and each column is one instant: an hour of the
*reference* row's day, read in every row's own clock. Move the pointer along
the strips and every row reads the instant under it; click, and the instant
stays parked while you compare, copy it or send it to a calendar.

## Running it

With a built `bintana` (on your `PATH`, or `build/bintana` from a checkout):

```sh
bintana bintana-hours
```

It needs the IANA time zone database. Linux and macOS have it in
`/usr/share/zoneinfo`; on Windows the Bintana runtime carries its own copy.

## What it does

**The timeline**

- **One grid for every place.** The columns are the hours of the reference
  row's day, from its midnight -- 25 of them the day its clocks go back, so the
  whole day is there, and every row lines up with them; every other row writes the hour its own clock
  shows at that same instant, minutes and all where a zone is not on the hour
  (Kolkata's `:30`, Kathmandu's `:45`).
- **Scrub to compare.** The pointer over the strips previews the instant
  under it, snapped to the quarter hour: a dashed line, and every row's time in
  the accent colour.
- **Park an hour.** A click, or Enter, pins it: the line goes solid, a bar
  names the instant, and the rows keep reading it. Escape or the bar's ✕
  discards it.
- **Daylight shading.** A cell is coloured by where the sun really is over
  that city at that hour -- day, twilight or night -- from the zone's own
  coordinates, so it holds inside the polar circles too. Sunrise and sunset
  are ticks under the strip and times beside it.
- **Date flags.** Where a new day begins inside a row, a flag names it, so a
  "tomorrow" is never silent.
- **Clock changes.** A row whose clocks move inside the day shown says so in
  words -- "Clocks in New York go back 1 hour on Sunday at 02:00 (EDT → EST)"
  -- and marks where.
- **Offset badges.** Each row says how far it is from the reference, not from
  UTC: `+3 h`, `−2:30 h`.

**The keyboard**

| Key | |
|---|---|
| <kbd>Tab</kbd> | to the grid |
| <kbd>←</kbd> / <kbd>→</kbd> | move the cursor a quarter of an hour, from wherever it is |
| <kbd>Enter</kbd> / <kbd>Space</kbd> | park the cursor |
| <kbd>Esc</kbd> | discard the parked time |
| <kbd>Alt</kbd>+<kbd>←</kbd> / <kbd>Alt</kbd>+<kbd>→</kbd> | the day before, the day after |
| <kbd>Ctrl</kbd>+<kbd>T</kbd> | back to today |
| <kbd>Ctrl</kbd>+<kbd>N</kbd> | add a time zone |
| <kbd>Ctrl</kbd>+<kbd>C</kbd> | copy the times |
| <kbd>Ctrl</kbd>+<kbd>E</kbd> | add to a calendar |
| <kbd>Ctrl</kbd>+<kbd>Q</kbd> | quit |

**Planning ahead**

- **Any day**, from the date button's calendar or the arrows beside it; the
  whole grid moves with it, clock changes included.
- **Copy the times** of the instant shown, one aligned line per place, with
  the day in brackets on a row that is on another day.
- **Add to a calendar**: a 30-minute event at that instant, timed in UTC, with
  the comparison as its description, handed to the desktop's calendar.

**Your list**

- **Search about four hundred zones** by city, country, abbreviation or id,
  accents folded ("sao" finds São Paulo), each with the time it is there now.
- **A label** on a row -- You, Family, Team -- with the city kept beside it.
- **The reference** is any row: its right-click menu says *Use as Reference*.
- **Reorder** by dragging a row's name, or with *Move Up* / *Move Down*.
- The list and the choices are kept in the application's settings.

**Appearance**: light, dark or the system's; a 12- or 24-hour clock; offset
badges and daylight shading can each be turned off. In English and Spanish.

## How it is built

Nothing is compiled. `modules/` is plain JavaScript that reads time through
the runtime's [`Zone`](https://github.com/getbintana/bintana-docs/blob/main/docs/reference/globals/Zone.md)
global -- QuickJS has no `Intl`, and `Zone` reads the IANA database's files --
and `forms/` are the two windows. The whole grid is one `DrawingArea`, painted
by `modules/Timeline.js`.

```sh
tests/run.sh          # the check (no display) and the window (on xvfb)
```

## License

MIT.
