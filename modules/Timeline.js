"use strict";
/*
 * Timeline: the grid, drawn. One painter routine for every row, so the
 * window's `DrawingArea` and a test's `Drawing.ToPng` draw the same thing.
 *
 * The grid is one shared span of hours: from midnight on the chosen day in
 * the *reference* zone, an hour per column -- 24 of them, or 25 on the day
 * the reference's clocks go back, so that whole day is on screen. A day the
 * clocks go forward is 23 hours and still gets 24 columns: the last is the
 * next day's first. Every row has the same columns, so they stay aligned, and
 * a row's extra hours are its own day before or after. Each row reads those same instants
 * in its own clock, so a column is one moment everywhere, and the hour written
 * in it is the hour that place's clock shows then -- "15" in Buenos Aires is
 * "3" in Tokyo, the next day. That is the whole idea: down a column is now
 * here, now there.
 *
 *     +--------------------------+------------------------------------+
 *     | You · Buenos Aires  15:04|  mié 25 |                          |  flags
 *     | Argentina · -03          | 0 1 2 3 4 5 ... 21 22 23           |  cells
 *     | [+3 h]                   | Sunrise 05:42 · Sunset 20:01       |  notes
 *     +--------------------------+------------------------------------+
 *
 * A row is drawn from a description (`view`) and nothing else: the rows, the
 * reference, the first instant, now, the cursor and the choices. What a row
 * costs to work out -- a reading an hour, the sun over the span, the next clock
 * change -- depends only on the zone, the span and the clock, and is kept in
 * `Timeline.cache` under those, so moving the pointer repaints without asking
 * the zone or the sun again.
 *
 * Geometry is a function of the width alone (`Geometry`), and so is the way
 * back from a point to a row and an instant (`Hit`, `InstantAt`), which is
 * what the window's mouse handlers and the tests both use.
 */

const PAD = 12;
const ROW_H = 84;
const TOP = 6;
const MARK_SPLIT = /^(\d+)(.*)$/;

const PALETTE = {
    light: {
        Day: "#fbe6a2", Twilight: "#ddd6ef", Night: "#bccae6", Plain: "#e6e7eb",
        Accent: "#1c71d8", AccentSoft: "rgba(28,113,216,0.12)", Now: "#e01b24",
        Dim: "rgba(0,0,0,0.58)", Rule: "rgba(0,0,0,0.09)", Hover: "rgba(0,0,0,0.035)",
        Warn: "#b5530b", Sun: "#c88800", FlagInk: "#ffffff",
    },
    dark: {
        Day: "#6b5622", Twilight: "#3e3859", Night: "#1f2942", Plain: "#36373d",
        Accent: "#78aeed", AccentSoft: "rgba(120,174,237,0.16)", Now: "#ff6b6b",
        Dim: "rgba(255,255,255,0.62)", Rule: "rgba(255,255,255,0.10)", Hover: "rgba(255,255,255,0.04)",
        Warn: "#ffa348", Sun: "#f6d32d", FlagInk: "#13253b",
    },
};

function roundRect(p, x, y, w, h, r) {
    const k = Math.min(r, w / 2, h / 2);
    p.MoveTo(x + k, y);
    p.LineTo(x + w - k, y);
    p.Arc(x + w - k, y + k, k, -90, 0);
    p.LineTo(x + w, y + h - k);
    p.Arc(x + w - k, y + h - k, k, 0, 90);
    p.LineTo(x + k, y + h);
    p.Arc(x + k, y + h - k, k, 90, 180);
    p.LineTo(x, y + k);
    p.Arc(x + k, y + k, k, 180, 270);
    p.ClosePath();
}

/* Text cut to a width, with an ellipsis, measured with the painter's font. */
function fit(p, text, width) {
    if (p.TextWidth(text) <= width) return text;
    let s = text;
    while (s.length > 1 && p.TextWidth(s + "…") > width) s = s.slice(0, -1);
    return s + "…";
}

function pill(p, text, x, y, fill, ink) {
    const w = p.TextWidth(text) + 12, h = p.TextHeight(text) + 4;
    p.Color = fill;
    roundRect(p, x, y, w, h, h / 2);
    p.Fill();
    p.Color = ink;
    p.Text(text, x + 6, y + 2);
    return w;
}

export class Timeline {

    /** How many columns the day `day` of the reference zone `id` takes: its
     *  length in hours, rounded up, and never fewer than 24 -- 25 the day its
     *  clocks go back (Lord Howe's half hour too), 24 the day they go forward. */
    static Hours(id, day) {
        const start = Zone.Instant(id, day).getTime();
        const end = Zone.Instant(id, Day.Add(day, 1)).getTime();
        return Math.max(24, Math.ceil((end - start) / HOUR));
    }

    /** Where everything is, for a grid `width` wide with `count` rows and
     *  `hours` columns (24 when not said). */
    static Geometry(width, count, hours) {
        const n = hours || 24;
        const nameW = Math.max(210, Math.min(300, Math.round(width * 0.27)));
        const stripW = Math.max(n * 12, width - nameW - PAD);
        return {
            Width: width, NameW: nameW, StripX: nameW, StripW: stripW,
            CellW: stripW / n, Hours: n, Span: n * HOUR, RowH: ROW_H, Top: TOP,
            Count: count, Height: Timeline.Height(count),
        };
    }

    /** How tall the grid is with `count` rows. */
    static Height(count) {
        return TOP + Math.max(1, count) * ROW_H + PAD;
    }

    /** The row and the part of it under a point: `{ Row, Area }`, `Area`
     *  `"Name"` or `"Strip"`, and `Row` -1 below the last row. */
    static Hit(geo, x, y) {
        const row = Math.floor((y - TOP) / ROW_H);
        if (y < TOP || row >= geo.Count) return { Row: -1, Area: "" };
        return { Row: row, Area: x < geo.StripX ? "Name" : "Strip" };
    }

    /** The instant under `x`, within the span. */
    static InstantAt(geo, start, x) {
        const f = Math.max(0, Math.min(1, (x - geo.StripX) / geo.StripW));
        return Math.min(start + geo.Span - 60000, start + f * geo.Span);
    }

    /** Where an instant is across the strip. */
    static XOf(geo, start, ms) {
        return geo.StripX + (ms - start) / geo.Span * geo.StripW;
    }

    /** An instant to the quarter hour: every zone's offset is a whole number
     *  of quarters, so a quarter of UTC is a quarter everywhere. */
    static Snap(ms) {
        const q = 15 * MINUTE;
        return Math.round(ms / q) * q;
    }

    /** What a row shows over the span of `hours` from `start`, worked out
     *  once per zone, span and clock. */
    static Facts(row, start, h24, hours) {
        const n = hours || 24, span = n * HOUR;
        const key = row.Id + "|" + row.Label + "|" + start + "|" + n + "|" + (h24 ? 24 : 12) + "|" + Locale.Current;
        const hit = Timeline.cache.get(key);
        if (hit) return hit;
        const place = row.Place.Lat === null ? null : { Lat: row.Place.Lat, Lon: row.Place.Lon };
        const marks = [], lights = [];
        for (let k = 0; k < n; k++) {
            const t = start + k * HOUR;
            marks.push(Readings.HourMark(Readings.Hhmm(row.Id, t), h24));
            const mid = t + HOUR / 2;
            lights.push(Sky.Light(place, mid, Time.Seconds(Zone.Time(row.Id, mid)) / 3600));
        }
        /* Every local midnight inside the span: the day that begins there. */
        const flags = [];
        let day = Zone.Day(row.Id, start);
        for (;;) {
            day = Day.Add(day, 1);
            const at = Zone.Instant(row.Id, day).getTime();
            if (at >= start + span) break;
            if (at > start) flags.push({ When: at, Day: day });
        }
        const crossings = place ? Sky.Crossings(place.Lat, place.Lon, start, start + span) : [];
        const change = Readings.Change(row.Id, start, start + span);
        let note = "", warn = false;
        if (change) {
            note = Readings.ChangeSentence(row.Label || row.Place.City, row.Id, change, h24);
            warn = true;
        } else if (crossings.length) {
            note = Readings.SunLine(row.Id, crossings, h24);
        } else if (place) {
            note = Sky.Elevation(place.Lat, place.Lon, start + span / 2) > 0
                ? Locale.Text("The sun does not set") : Locale.Text("The sun does not rise");
        }
        const facts = { Marks: marks, Lights: lights, Flags: flags, Crossings: crossings,
                        Change: change, Note: note, Warn: warn };
        if (Timeline.cache.size > 300) Timeline.cache.clear();
        Timeline.cache.set(key, facts);
        return facts;
    }

    /** Paints the whole grid. `view` is
     *  `{ Rows, Reference, Start, Hours, Now, Cursor, Parked, H24, Pills, Daylight,
     *     Hover, Focused, Drag }` -- `Rows` each `{ Id, Label, Place }`,
     *  `Reference` an index, `Cursor` an instant or null, `Drag`
     *  `{ From, To }` or null. */
    static Paint(p, width, height, view) {
        const c = p.Dark ? PALETTE.dark : PALETTE.light;
        const ink = p.Foreground;
        const geo = Timeline.Geometry(width, view.Rows.length, view.Hours);
        p.Antialias = true;

        if (!view.Rows.length) {
            p.Font = "Bold 13";
            p.Color = c.Dim;
            const t1 = Locale.Text("No time zones yet");
            p.Text(t1, (width - p.TextWidth(t1)) / 2, TOP + 24);
            p.Font = "10";
            const t2 = Locale.Text("Add one with the + button, or Ctrl+N");
            p.Text(t2, (width - p.TextWidth(t2)) / 2, TOP + 50);
            return;
        }

        const ref = view.Rows[view.Reference] || view.Rows[0];
        const shown = view.Cursor === null || view.Cursor === undefined ? view.Now : view.Cursor;
        const refDay = Zone.Day(ref.Id, shown);
        const refOffset = Zone.At(ref.Id, shown).Offset;
        const last = TOP + view.Rows.length * ROW_H;

        view.Rows.forEach((row, i) => {
            const y = TOP + i * ROW_H;
            const facts = Timeline.Facts(row, view.Start, view.H24, geo.Hours);
            const at = Zone.At(row.Id, shown);

            /* The row's ground: the reference tinted, the hovered one shaded. */
            if (i === view.Reference) { p.Color = c.AccentSoft; p.Rectangle(0, y + 2, geo.NameW - 6, ROW_H - 4); p.Fill(); }
            else if (i === view.Hover) { p.Color = c.Hover; p.Rectangle(0, y + 2, width, ROW_H - 4); p.Fill(); }
            if (i > 0) { p.Color = c.Rule; p.Rectangle(PAD, y, width - 2 * PAD, 1); p.Fill(); }

            /* The name panel: the time on the right, the names on the left. */
            p.Font = "Bold 16";
            const clock = Readings.Clock(Readings.Hhmm(row.Id, shown), view.H24);
            const cw = p.TextWidth(clock);
            p.Color = view.Cursor === null || view.Cursor === undefined ? ink : c.Accent;
            p.Text(clock, geo.NameW - 16 - cw, y + 10);
            /* The day beside the second line, when it is not the reference's;
             * each line of names gets the room its own right side leaves. */
            const day = Zone.Day(row.Id, shown);
            let dw = 0;
            p.Font = "9";
            if (day !== refDay) {
                p.Color = c.Dim;
                const d = Readings.ShortDay(day);
                dw = p.TextWidth(d);
                p.Text(d, geo.NameW - 16 - dw, y + 36);
            }
            p.Font = "Bold 11";
            p.Color = ink;
            p.Text(fit(p, row.Label || row.Place.City, geo.NameW - PAD - 24 - cw), PAD, y + 12);
            p.Font = "9";
            p.Color = c.Dim;
            const where = [row.Label ? row.Place.City : "", row.Place.CountryName, at.Abbreviation]
                .filter((s) => s).join(" · ");
            p.Text(fit(p, where, geo.NameW - PAD - 16 - (dw ? dw + 8 : 0)), PAD, y + 34);
            p.Font = "8";
            if (i === view.Reference) pill(p, Locale.Text("reference"), PAD, y + 56, c.Accent, c.FlagInk);
            else if (view.Pills) pill(p, Readings.Offset(at.Offset - refOffset), PAD, y + 56, c.AccentSoft, ink);

            /* The cells: one per hour of the span, coloured by the sun. */
            const cy = y + 26, ch = 30;
            /* An hour's mark is its number, then what is not the number -- the
             * minutes of a zone off the hour, a.m. or p.m. -- in a smaller hand. */
            const big = geo.CellW >= 30 ? "9" : "8", small = "6.5";
            const marks = facts.Marks.map((m) => {
                const n = MARK_SPLIT.exec(m);
                p.Font = big; const wa = p.TextWidth(n[1]);
                p.Font = small; const wb = n[2] ? p.TextWidth(n[2]) : 0;
                return { Main: n[1], Rest: n[2], Width: wa + wb, Main_W: wa };
            });
            const every = marks.some((m) => m.Width > geo.CellW - 3) ? 2 : 1;
            for (let k = 0; k < geo.Hours; k++) {
                const x = geo.StripX + k * geo.CellW;
                p.Color = view.Daylight ? c[facts.Lights[k]] : c.Plain;
                roundRect(p, x + 1, cy, geo.CellW - 2, ch, 4);
                p.Fill();
                if (k % every === 0) {
                    const m = marks[k], left = x + (geo.CellW - m.Width) / 2;
                    p.Color = ink;
                    p.Font = big;
                    const top = cy + (ch - p.TextHeight(m.Main)) / 2;
                    p.Text(m.Main, left, top);
                    if (m.Rest) { p.Font = small; p.Text(m.Rest, left + m.Main_W, top); }
                }
            }

            /* Sunrise and sunset, as ticks under the cells. */
            if (view.Daylight) {
                p.Color = c.Sun;
                for (const cr of facts.Crossings) {
                    const x = Timeline.XOf(geo, view.Start, cr.When);
                    p.Polygon(cr.Rise ? [x - 4, cy + ch + 5, x + 4, cy + ch + 5, x, cy + ch]
                                      : [x - 4, cy + ch, x + 4, cy + ch, x, cy + ch + 5]);
                    p.Fill();
                }
            }

            /* The days that begin inside the span, flagged where they begin. */
            p.Font = "Bold 8";
            for (const f of facts.Flags) {
                const x = Timeline.XOf(geo, view.Start, f.When);
                p.Color = c.Accent;
                p.Rectangle(x - 1, y + 8, 2, cy + ch - y - 8);
                p.Fill();
                const label = Readings.ShortDay(f.Day);
                const w = p.TextWidth(label) + 12;
                pill(p, label, Math.min(x + 1, geo.StripX + geo.StripW - w), y + 6, c.Accent, c.FlagInk);
            }

            /* The clocks moving, as a dashed line where they move. */
            if (facts.Change) {
                const x = Timeline.XOf(geo, view.Start, facts.Change.When);
                p.Color = c.Warn;
                p.LineWidth = 2;
                p.LineDash = [4, 3];
                p.MoveTo(x, cy - 4);
                p.LineTo(x, cy + ch + 4);
                p.Stroke();
                p.LineDash = [];
            }

            if (facts.Note) {
                p.Font = "8.5";
                p.Color = facts.Warn ? c.Warn : c.Dim;
                p.Text(fit(p, facts.Note, geo.StripW - 4), geo.StripX + 2, cy + ch + 8);
            }
        });

        /* Now, across every row. */
        if (view.Now >= view.Start && view.Now < view.Start + geo.Span) {
            const x = Timeline.XOf(geo, view.Start, view.Now);
            p.Color = c.Now;
            p.Rectangle(x - 1, TOP + 4, 2, last - TOP - 8);
            p.Fill();
            p.Arc(x, TOP + 4, 4, 0, 360);
            p.Fill();
        }

        /* The cursor: a line where the pointer, the keyboard or a parked time is. */
        if (view.Cursor !== null && view.Cursor !== undefined) {
            const x = Timeline.XOf(geo, view.Start, view.Cursor);
            p.Color = c.Accent;
            p.LineWidth = view.Parked ? 3 : 1.5;
            p.LineDash = view.Parked ? [] : [5, 3];
            p.MoveTo(x, TOP + 2);
            p.LineTo(x, last - 2);
            p.Stroke();
            p.LineDash = [];
        }

        /* The keyboard's focus: a frame around the strips. */
        if (view.Focused) {
            p.Color = c.Accent;
            p.LineWidth = 1;
            p.LineDash = [2, 2];
            p.Rectangle(geo.StripX - 2, TOP + 1, geo.StripW + 4, last - TOP - 2);
            p.Stroke();
            p.LineDash = [];
        }

        /* A row being dragged: where it would go. */
        if (view.Drag) {
            const y = TOP + view.Drag.To * ROW_H;
            p.Color = c.Accent;
            p.Rectangle(PAD, y - 2, width - 2 * PAD, 3);
            p.Fill();
        }
    }
}

Timeline.cache = new Map();
