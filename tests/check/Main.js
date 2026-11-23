"use strict";
/*
 * The check: everything that is not the window, with no display. The modules
 * are loaded exactly as the application loads them (the same `sources`, in
 * the same order), and every expected value comes from somewhere else -- the
 * almanac for the sun, the IANA database's own transitions for the clocks --
 * so a test cannot agree with the code by construction.
 *
 * It reads the machine's tzdata; the values below are tzdata 2026f's and have
 * not changed in years for these zones. tests/run.sh sets LC_ALL=C.UTF-8 and
 * LANGUAGE=C, so the words are the msgids and the weekdays English.
 */

let passed = 0;
const failures = [];

function check(name, cond, detail) {
    if (cond) passed++;
    else failures.push(detail ? name + ": " + detail : name);
}
function eq(name, got, want) {
    check(name, got === want, "expected " + JSON.stringify(want) + ", got " + JSON.stringify(got));
}
function near(name, got, want, tolerance) {
    check(name, Math.abs(got - want) <= tolerance, "expected " + want + " +/- " + tolerance + ", got " + got);
}

const BA = "America/Argentina/Buenos_Aires";
const NY = "America/New_York";
const TOKYO = "Asia/Tokyo";
const KTM = "Asia/Kathmandu";
const ms = (iso) => new Date(iso).getTime();

function sky() {
    /* Buenos Aires at the June solstice: sunrise 08:00 and sunset 17:50 local
     * (11:00 and 20:50 UTC), as the almanac and timeanddate.com give them. */
    const from = Zone.Instant(BA, "2026-06-21").getTime();
    const cr = Sky.Crossings(-34.6, -58.45, from, from + 24 * HOUR);
    eq("Buenos Aires has one sunrise and one sunset", cr.length, 2);
    check("the first is the sunrise", cr[0] && cr[0].Rise === true);
    near("sunrise, minutes from 11:00 UTC", (cr[0].When - ms("2026-06-21T11:00:00Z")) / MINUTE, 0, 2);
    near("sunset, minutes from 20:50 UTC", (cr[1].When - ms("2026-06-21T20:50:00Z")) / MINUTE, 0, 2);
    eq("the sun line", Readings.SunLine(BA, cr, true), "Sunrise 08:00 · Sunset 17:50");

    /* Noon at the solstice: 90 - latitude - obliquity. */
    near("the noon elevation", Sky.Elevation(-34.6, -58.45, ms("2026-06-21T15:52:00Z")), 90 - 34.6 - 23.44, 0.1);

    /* Longyearbyen, 78 N: midnight sun in June, polar night in December. */
    const lyr = Places.Describe("Arctic/Longyearbyen");
    const june = Zone.Instant(lyr.Id, "2026-06-21").getTime();
    const dec = Zone.Instant(lyr.Id, "2026-12-21").getTime();
    eq("no sunset at 78 N in June", Sky.Crossings(lyr.Lat, lyr.Lon, june, june + 24 * HOUR).length, 0);
    eq("no sunrise at 78 N in December", Sky.Crossings(lyr.Lat, lyr.Lon, dec, dec + 24 * HOUR).length, 0);
    eq("June midnight is day there", Sky.Light({ Lat: lyr.Lat, Lon: lyr.Lon }, june, 0), "Day");
    eq("December noon is night there", Sky.Light({ Lat: lyr.Lat, Lon: lyr.Lon }, dec + 12 * HOUR, 12), "Night");
    const facts = Timeline.Facts({ Id: lyr.Id, Label: "", Place: lyr }, june, true);
    eq("the row says so", facts.Note, "The sun does not set");

    /* A zone that is no place is judged by its hour. */
    eq("UTC at noon", Sky.Light(null, 0, 12), "Day");
    eq("UTC at 06:30", Sky.Light(null, 0, 6.5), "Twilight");
    eq("UTC at 03:00", Sky.Light(null, 0, 3), "Night");
}

function readings() {
    eq("a 12-hour clock", Readings.Clock("15:04", false), "3:04 PM");
    eq("midnight on a 12-hour clock", Readings.Clock("00:05", false), "12:05 AM");
    eq("a 24-hour clock", Readings.Clock("09:30", true), "09:30");
    eq("an hour mark", Readings.HourMark("07:00", true), "7");
    eq("an hour mark off the hour", Readings.HourMark("15:45", true), "15:45");
    eq("a 12-hour mark", Readings.HourMark("00:30", false), "12:30a");
    eq("a 12-hour afternoon mark", Readings.HourMark("13:00", false), "1p");
    eq("an offset behind", Readings.Offset(-150), "−2:30 h");
    eq("an offset ahead", Readings.Offset(345), "+5:45 h");
    eq("whole hours", Readings.Offset(720), "+12 h");
    eq("the same", Readings.Offset(0), "same time");
    eq("a duration", Readings.Duration(90), "1 hour 30 minutes");
    eq("one hour", Readings.Duration(60), "1 hour");
    eq("half an hour", Readings.Duration(30), "30 minutes");
    eq("a short day", Readings.ShortDay("2026-11-25"), "Wed 25");

    /* New York falls back at 02:00 EDT on 1 November 2026, 06:00 UTC. */
    const fall = Zone.Instant(NY, "2026-11-01").getTime();
    const back = Readings.Change(NY, fall, fall + 24 * HOUR);
    eq("the fall change", back && new Date(back.When).toISOString(), "2026-11-01T06:00:00.000Z");
    eq("it goes back an hour", back && back.Minutes, -60);
    eq("at 02:00 by the clock", Readings.ChangeTime(NY, back), "02:00");
    eq("the sentence", Readings.ChangeSentence("New York", NY, back, true),
        "Clocks in New York go back 1 hour on Sunday at 02:00 (EDT → EST)");

    /* And springs forward at 02:00 EST on 8 March, 07:00 UTC. */
    const spring = Zone.Instant(NY, "2026-03-08").getTime();
    const fwd = Readings.Change(NY, spring, spring + 24 * HOUR);
    eq("the spring change", fwd && new Date(fwd.When).toISOString(), "2026-03-08T07:00:00.000Z");
    eq("the spring sentence on a 12-hour clock", Readings.ChangeSentence("New York", NY, fwd, false),
        "Clocks in New York go forward 1 hour on Sunday at 2:00 AM (EST → EDT)");

    /* Lord Howe moves half an hour. */
    const lh = "Australia/Lord_Howe";
    const lhDay = Zone.Instant(lh, "2026-04-05").getTime();
    const half = Readings.Change(lh, lhDay, lhDay + 24 * HOUR);
    eq("Lord Howe moves 30 minutes", half && half.Minutes, -30);

    eq("no change in Tokyo", Readings.Change(TOKYO, 0, 400 * 24 * HOUR), null);
    eq("a change just after the span is not in it", Readings.Change(NY, fall - 24 * HOUR, back.When), null);
    check("a change at the span's first instant is in it", Readings.Change(NY, back.When, back.When + HOUR) !== null);
}

function places() {
    eq("a city from an id", Places.City(BA), "Buenos Aires");
    eq("a city of one word", Places.City("UTC"), "UTC");
    const ba = Places.Describe(BA);
    eq("its country", ba.CountryName, "Argentina");
    near("its latitude", ba.Lat, -34.6, 0.01);
    eq("UTC has no place", Places.Describe("UTC").Lat, null);
    check("a known zone", Places.Known(TOKYO));
    check("an unknown one", !Places.Known("Mars/Olympus"));
    const all = Places.All();
    check("about four hundred places", all.length > 350, String(all.length));
    eq("UTC at the end", all[all.length - 1].Id, "UTC");

    const when = ms("2026-11-24T18:00:00Z");
    eq("accents fold: sao", Places.Search("sao", when)[0].Id, "America/Sao_Paulo");
    eq("by abbreviation", Places.Search("jst", when).map((p) => p.Id).join(), TOKYO);
    eq("by country", Places.Search("japan", when).map((p) => p.Id).join(), TOKYO);
    eq("two words", Places.Search("new york", when)[0].Id, NY);
    check("a prefix comes first", Places.Search("par", when)[0].City.startsWith("Par"),
        Places.Search("par", when)[0].City);
    eq("nothing found", Places.Search("zzzzqq", when).length, 0);
    eq("a limit", Places.Search("", when, 10).length, 10);
}

function share() {
    const rows = [{ Id: BA, Label: "You" }, { Id: TOKYO, Label: "" }, { Id: KTM, Label: "" }];
    const at = ms("2026-11-24T18:00:00Z");
    const lines = Share.Text(rows, BA, at, true).split("\n");
    eq("the heading's place", lines[0].endsWith(", 15:00 in Buenos Aires"), true);
    eq("the reference row", lines[2], "You (Buenos Aires)  15:00  -03");
    eq("the next day, flagged", lines[3], "Tokyo               03:00  JST    [Wed 25]");
    eq("a zone off the hour", lines[4], "Kathmandu           23:45  +0545");
    eq("a 12-hour block", Share.Text(rows, BA, at, false).split("\n")[2], "You (Buenos Aires)   3:00 PM  -03");

    const ics = Share.Ics(rows, BA, at, true, ms("2026-11-22T12:00:00Z"));
    check("CRLF line ends", ics.indexOf("\r\n") > 0 && ics.split("\r\n").every((l) => l.indexOf("\n") < 0));
    check("the start, in UTC", ics.includes("\r\nDTSTART:20261124T180000Z\r\n"));
    check("half an hour long", ics.includes("\r\nDTEND:20261124T183000Z\r\n"));
    check("the stamp", ics.includes("\r\nDTSTAMP:20261122T120000Z\r\n"));
    check("commas escaped", ics.includes("Buenos Aires\\n\\nYou") || ics.includes("\\,"));
    const bytes = (s) => { let n = 0; for (const ch of s) { const c = ch.codePointAt(0); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; } return n; };
    check("every line at most 75 octets", ics.split("\r\n").every((l) => bytes(l) <= 75));

    const long = "DESCRIPTION:" + "é".repeat(100);
    const folded = Share.Fold(long);
    check("a fold never splits a character", folded.split("\r\n").every((l) => bytes(l) <= 75));
    eq("unfolding gives it back", folded.split("\r\n ").join(""), long);
}

function prefs() {
    Settings.Clear();
    const first = Prefs.Load();
    eq("the first run has this machine's zone", first.Zones.map((z) => z.Id).join(), Zone.Local);
    eq("and it is the reference", first.Reference, Zone.Local);
    eq("a 24-hour clock by default", first.Clock24, true);

    Settings.Set("zones", [{ Id: TOKYO, Label: "Team" }, { Id: "Mars/Olympus" }, { Id: TOKYO }, { Id: BA, Label: 3 }, "x"]);
    Settings.Set("reference", "Mars/Olympus");
    const s = Prefs.Load();
    eq("unknown and repeated zones are dropped", s.Zones.map((z) => z.Id).join(), TOKYO + "," + BA);
    eq("a label that is not text is none", s.Zones[1].Label, "");
    eq("a reference that is gone is the first", s.Reference, TOKYO);

    s.Zones.push({ Id: KTM, Label: "Ops" });
    s.Reference = KTM;
    Prefs.SaveZones(s);
    Prefs.SaveChoice("clock24", false);
    const back = Prefs.Load();
    eq("the list round-trips", back.Zones.map((z) => z.Id + ":" + z.Label).join(), TOKYO + ":Team," + BA + ":," + KTM + ":Ops");
    eq("the reference round-trips", back.Reference, KTM);
    eq("a choice round-trips", back.Clock24, false);
    Settings.Clear();
}

function timeline() {
    const geo = Timeline.Geometry(1100, 3);
    eq("the name panel", geo.NameW, 297);
    eq("the strip", geo.StripW, 791);
    eq("the height", geo.Height, Timeline.Height(3));
    const second = Timeline.Hit(geo, 10, geo.Top + geo.RowH + 5);
    eq("a hit on the second row's name", second.Row + ":" + second.Area, "1:Name");
    eq("a hit on a strip", Timeline.Hit(geo, 600, geo.Top + 5).Area, "Strip");
    eq("below the last row", Timeline.Hit(geo, 600, geo.Top + 3 * geo.RowH + 1).Row, -1);

    const start = Zone.Instant(BA, "2026-11-24").getTime();
    eq("the strip's first instant", Timeline.InstantAt(geo, start, geo.StripX), start);
    eq("its middle", Timeline.InstantAt(geo, start, geo.StripX + geo.StripW / 2), start + 12 * HOUR);
    check("never past the span", Timeline.InstantAt(geo, start, 5000) < start + 24 * HOUR);
    eq("and back to x", Timeline.XOf(geo, start, start + 12 * HOUR), geo.StripX + geo.StripW / 2);
    eq("a snap down", Timeline.Snap(start + 7 * MINUTE), start);
    eq("a snap up", Timeline.Snap(start + 8 * MINUTE), start + 15 * MINUTE);

    /* The columns are the reference day's hours: 25 the day its clocks go
     * back, so the whole day is on screen, and never fewer than 24. */
    eq("an ordinary day", Timeline.Hours(BA, "2026-11-24"), 24);
    eq("New York falling back", Timeline.Hours(NY, "2026-11-01"), 25);
    eq("New York springing forward is still 24", Timeline.Hours(NY, "2026-03-08"), 24);
    eq("Lord Howe's half hour back rounds up", Timeline.Hours("Australia/Lord_Howe", "2026-04-05"), 25);
    eq("and its half hour forward", Timeline.Hours("Australia/Lord_Howe", "2026-10-04"), 24);
    const fall = Zone.Instant(NY, "2026-11-01").getTime();
    const g25 = Timeline.Geometry(1100, 3, 25);
    eq("25 columns share the strip", g25.CellW, g25.StripW / 25);
    eq("the span is 25 hours", g25.Span, 25 * HOUR);
    check("the last instant is in the 25th hour",
          Timeline.InstantAt(g25, fall, 5000) > fall + 24 * HOUR);
    const nyFacts = Timeline.Facts({ Id: NY, Label: "", Place: Places.Describe(NY) }, fall, true, 25);
    eq("25 marks", nyFacts.Marks.length, 25);
    eq("1 o'clock twice", nyFacts.Marks.slice(0, 4).join(), "0,1,1,2");
    eq("and the day's last hour is in it", nyFacts.Marks[24], "23");
    const baFacts = Timeline.Facts({ Id: BA, Label: "", Place: Places.Describe(BA) }, fall, true, 25);
    eq("another row reads the same 25 instants", baFacts.Marks.length, 25);
    eq("into its own next day", baFacts.Marks[24], "1");
    eq("which it flags", baFacts.Flags.map((f) => f.Day).join(), "2026-11-02");

    const tokyo = { Id: TOKYO, Label: "", Place: Places.Describe(TOKYO) };
    const f = Timeline.Facts(tokyo, start, true);
    eq("Tokyo's first hour", f.Marks[0], "12");
    eq("Tokyo's last", f.Marks[23], "11");
    eq("one day begins inside the span", f.Flags.length, 1);
    eq("the day it is", f.Flags[0].Day, "2026-11-25");
    eq("where it begins", f.Flags[0].When, Zone.Instant(TOKYO, "2026-11-25").getTime());
    eq("24 lights", f.Lights.length, 24);
    eq("Tokyo's noon hour is day", f.Lights[0], "Day");
    check("the facts are kept", Timeline.Facts(tokyo, start, true) === f);

    /* Painting, with no display: every state once. */
    const rows = [BA, TOKYO, KTM, NY, "UTC"].map((id) => ({ Id: id, Label: id === BA ? "You" : "", Place: Places.Describe(id) }));
    const base = { Rows: rows, Reference: 0, Start: start, Now: start + 15 * HOUR, Cursor: null, Parked: false,
                   H24: true, Pills: true, Daylight: true, Hover: -1, Focused: false, Drag: null };
    const views = [
        base,
        { ...base, Cursor: start + 9 * HOUR, Parked: true, Focused: true, Hover: 2 },
        { ...base, H24: false, Pills: false, Daylight: false, Drag: { From: 0, To: 3 } },
        { ...base, Rows: [] },
        { ...base, Reference: 3, Start: Zone.Instant(NY, "2026-11-01").getTime(), Hours: 25 },
    ];
    views.forEach((v, i) => {
        try {
            const png = Drawing.ToPng(900, Timeline.Height(v.Rows.length), (p, w, h) => Timeline.Paint(p, w, h, v));
            check("view " + i + " paints", png.Length > 1000, String(png.Length));
        } catch (e) { failures.push("view " + i + " paints: " + e.message); }
    });
    if (Environment.Get("HOURS_KEEP")) {
        Drawing.Save(Environment.Get("HOURS_KEEP") + "/check-grid.png", 1100, Timeline.Height(5), (p, w, h) => {
            p.Color = "#ffffff"; p.Rectangle(0, 0, w, h); p.Fill(); Timeline.Paint(p, w, h, views[4]);
        });
    }
}

/* Every handler in a form's .js names something its .form declares: a
 * control, a menu item, a command or a part. A misspelt one is dead in
 * silence; this is the check the guide asks for. */
function wiring() {
    const dir = File.Join(Application.Directory, "..", "..", "forms");
    const HANDLER = new Regex("^    ([A-Z]\\w*)_(\\w+)\\s*\\(", { Multiline: true });
    for (const form of Directory.Files(dir, { Pattern: "*.form" })) {
        const spec = File.LoadJson(form);
        const names = new Set(["Form"]);
        const walk = (n) => {
            if (n.name) names.add(n.name);
            for (const c of n.children || []) walk(c);
            for (const m of (n.properties && n.properties.Menu) || []) walk(m);
        };
        walk(spec);
        for (const a of spec.actions || []) names.add(a.name);
        for (const c of spec.components || []) names.add(c.name);
        for (const m of spec.menus || []) walk(m);
        const js = File.Load(form.slice(0, -5) + ".js");
        let n = 0;
        for (const m of HANDLER.Matches(js)) {
            n++;
            check(File.Name(form) + ": " + m.Group(1) + "_" + m.Group(2) + " names a declared control", names.has(m.Group(1)));
        }
        check(File.Name(form) + " has handlers", n > 0);
    }
}

function Main() {
    for (const [name, fn] of [["sky", sky], ["readings", readings], ["places", places], ["share", share],
                              ["prefs", prefs], ["timeline", timeline], ["wiring", wiring]]) {
        try { fn(); }
        catch (e) { failures.push(name + ": uncaught " + e.message + "\n" + (e.stack || "")); }
    }
    for (const f of failures) print("  FAIL  " + f);
    print("check: " + passed + " passed, " + failures.length + " failed");
    Application.Quit(failures.length ? 1 : 0);
}
