"use strict";
/*
 * The window, driven: MainForm and AddForm built from their real .form files
 * (symlinked here), on a virtual display, through the handlers and commands
 * the runtime dispatches to by name. tests/check proves those names are
 * declared; this proves what they do.
 *
 * It waits by polling for the fact it needs, never by counting frames, and
 * never opens anything outside itself: `openUri` is replaced on the instance,
 * so the invitation is written and checked but no calendar starts.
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

const BA = "America/Argentina/Buenos_Aires";
const NY = "America/New_York";
const TOKYO = "Asia/Tokyo";
const KTM = "Asia/Kathmandu";

class UiTest extends Form {

    Form_Open() {
        this.it = this.steps();
        Timer.After(0, () => this.next());
    }

    next() {
        let r;
        try { r = this.it.next(); }
        catch (e) {
            failures.push("uncaught: " + e.message + "\n" + (e.stack || ""));
            return this.finish();
        }
        if (r.done) return this.finish();
        Timer.After(r.value || 20, () => this.next());
    }

    finish() {
        for (const f of failures) print("  FAIL  " + f);
        print("ui: " + passed + " passed, " + failures.length + " failed");
        Application.Quit(failures.length ? 1 : 0);
    }

    ids(fm) { return fm.rows.map((r) => r.Id).join(","); }

    *steps() {
        Settings.Clear();
        Settings.Set("zones", [{ Id: BA, Label: "You" }, { Id: NY }, { Id: TOKYO }, { Id: KTM }]);
        Settings.Set("reference", BA);

        const fm = new MainForm();
        fm.openUri = (uri) => { this.opened = uri; };
        fm.Show();
        for (let i = 0; i < 150 && !(fm.Grid1.Bounds().Width > 0); i++) yield 20;
        check("the grid has a size", fm.Grid1.Bounds().Width > 0);

        /* What the window starts with. */
        eq("the saved rows", this.ids(fm), [BA, NY, TOKYO, KTM].join());
        eq("the grid is as tall as its rows", fm.Grid1.Height, Timeline.Height(4));
        check("the day is today", fm.BtnDate.Text.startsWith("Today, "), fm.BtnDate.Text);
        eq("no Today button on today", fm.BtnToday.Visible, false);
        eq("no parked bar", fm.ParkBar.Visible, false);
        eq("nothing to discard", fm.ActDiscard.Enabled, false);
        eq("the menu shows the clock", fm.MnuClock24.Value, true);
        eq("three styles", fm.MnuTheme.Items.length, 3);

        const geo = fm.geometry();
        eq("the geometry is the grid's", geo.Width, fm.Grid1.Bounds().Width);
        const rowY = (i) => geo.Top + i * geo.RowH + 40;
        const three = Zone.Instant(BA, fm.shownDay, "15:00").getTime();
        const x = Timeline.XOf(geo, fm.start, three) + 2;

        /* The pointer previews. */
        fm.Grid1_MouseMove(x, rowY(1));
        eq("the pointer previews 15:00", fm.cursor, three);
        eq("a preview is not parked", fm.parked, false);
        check("a screen reader hears it", fm.Grid1.AccessibleDescription.includes("15:00 in Buenos Aires"),
            fm.Grid1.AccessibleDescription);
        fm.Grid1_MouseLeave();
        eq("leaving clears it", fm.cursor, null);

        /* A click parks it. */
        fm.Grid1_MouseDown(x, rowY(0), 1, false, false);
        fm.Grid1_MouseUp(x, rowY(0), 1, false, false);
        eq("a click parks", fm.parked, true);
        eq("at the hour clicked", fm.cursor, three);
        yield 20;
        eq("the bar shows", fm.ParkBar.Visible, true);
        check("the bar names it", fm.LblParked.Text.endsWith(", 15:00 in You"), fm.LblParked.Text);
        eq("Escape may discard", fm.ActDiscard.Enabled, true);
        fm.Grid1_MouseMove(x + 200, rowY(1));
        eq("the pointer does not move a parked time", fm.cursor, three);
        check("Right is consumed", fm.Grid1_KeyPress("Right") === true);
        eq("Right moves a quarter", fm.cursor, three + 15 * MINUTE);
        check("the bar follows", fm.LblParked.Text.endsWith(", 15:15 in You"), fm.LblParked.Text);
        fm.Grid1_KeyPress("Left");
        fm.Grid1_KeyPress("Left");
        eq("Left moves back", fm.cursor, three - 15 * MINUTE);
        eq("other keys pass", fm.Grid1_KeyPress("a"), false);

        /* Copy, and the invitation. */
        fm.ActCopy.Execute();
        let pasted = null;
        Clipboard.Paste((t) => { pasted = t; });
        for (let i = 0; i < 100 && pasted === null; i++) yield 20;
        check("the times are on the clipboard", pasted && pasted.includes("Tokyo") && pasted.includes("02:45"), pasted);
        eq("and the window says so", fm.LblStatus.Text, "Times copied");

        fm.ActEvent.Execute();
        check("the invitation is handed over", this.opened && this.opened.startsWith("file:///"), this.opened);
        check("it is written", File.Exists(fm.lastEvent), fm.lastEvent);
        const stamp = new Date(fm.cursor).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
        check("it starts at the parked time", File.Load(fm.lastEvent).includes("DTSTART:" + stamp), stamp);
        File.Delete(fm.lastEvent);

        fm.ActDiscard.Execute();
        eq("discarded", fm.parked, false);
        eq("back to now", fm.cursor, null);
        yield 20;
        eq("the bar goes", fm.ParkBar.Visible, false);

        /* Enter parks where the keyboard is. */
        fm.Grid1_KeyPress("Right");
        fm.Grid1_KeyPress("Return");
        eq("Enter parks", fm.parked, true);
        fm.ActDiscard.Execute();

        /* On another day the keyboard starts at now's time of day there, so
         * Enter parks a column the grid shows: it parked now itself, on the
         * day before, and the bar named a day that was not on screen. */
        const nowHhmm = Readings.Hhmm(BA, Timeline.Snap(fm.now));
        fm.ActNextDay.Execute();
        fm.Grid1_KeyPress("Return");
        check("Enter on another day parks inside it",
              fm.cursor >= fm.start && fm.cursor < fm.start + fm.hours * HOUR,
              new Date(fm.cursor).toISOString() + " vs " + new Date(fm.start).toISOString());
        eq("at now's time of day there", Readings.Hhmm(BA, fm.cursor), nowHhmm);
        check("and the bar names that day", fm.LblParked.Text.includes(Readings.LongDay(fm.shownDay)),
              fm.LblParked.Text);
        fm.ActDiscard.Execute();
        fm.Grid1_KeyPress("Right");
        eq("an arrow starts there too", fm.cursor, fm.clampToSpan(Zone.Instant(BA, fm.shownDay, nowHhmm).getTime() + 15 * MINUTE));
        fm.ActToday.Execute();

        /* Other days. */
        const today = fm.shownDay;
        fm.ActNextDay.Execute();
        eq("the next day", fm.shownDay, Day.Add(today, 1));
        eq("a Today button", fm.BtnToday.Visible, true);
        check("the date is not today", !fm.BtnDate.Text.startsWith("Today"), fm.BtnDate.Text);
        eq("the grid starts at that midnight", fm.start, Zone.Instant(BA, Day.Add(today, 1)).getTime());
        fm.ActToday.Execute();
        eq("back to today", fm.shownDay, today);
        eq("following the clock", fm.day, null);

        fm.BtnDate.Click();
        for (let i = 0; i < 100 && !(fm.calendar && Popover.IsOpen(fm.calendar)); i++) yield 20;
        check("the calendar opens", fm.calendar && Popover.IsOpen(fm.calendar));
        fm.calendar.Value = "2026-12-25";
        for (let i = 0; i < 100 && fm.shownDay !== "2026-12-25"; i++) yield 20;
        eq("a day from the calendar", fm.shownDay, "2026-12-25");
        check("the calendar closes", !Popover.IsOpen(fm.calendar));
        fm.ActToday.Execute();

        /* A row's menu. */
        fm.Grid1_MouseDown(20, rowY(2), 3, false, false);
        eq("the menu is Tokyo's", fm.menuRow, 2);
        eq("it can be the reference", fm.MnuReference.Enabled, true);
        eq("it has no label to clear", fm.MnuClearLabel.Enabled, false);
        fm.MnuReference.Click();
        eq("Tokyo is the reference", Settings.Get("reference", ""), TOKYO);
        eq("the grid starts at Tokyo's midnight", fm.start, Zone.Instant(TOKYO, Zone.Day(TOKYO, fm.now)).getTime());
        fm.Grid1_MouseDown(20, rowY(2), 3, false, false);
        eq("the reference cannot be made it again", fm.MnuReference.Enabled, false);
        fm.MnuMoveUp.Click();
        eq("moved up", this.ids(fm), [BA, TOKYO, NY, KTM].join());
        eq("and saved", Settings.Get("zones", []).map((z) => z.Id).join(), [BA, TOKYO, NY, KTM].join());
        fm.Grid1_MouseDown(20, rowY(0), 3, false, false);
        eq("the first cannot move up", fm.MnuMoveUp.Enabled, false);
        eq("a label to clear", fm.MnuClearLabel.Enabled, true);
        fm.MnuClearLabel.Click();
        eq("the label is gone", fm.rows[0].Label, "");
        eq("and saved", Settings.Get("zones", [])[0].Label, "");
        fm.Grid1_MouseDown(20, geo.Top + 10 * geo.RowH, 3, false, false);
        eq("below the rows, nothing to do", fm.MnuRemove.Enabled, false);

        /* Dragging a name. */
        fm.Grid1_MouseDown(20, rowY(0), 1, false, false);
        fm.Grid1_MouseMove(20, geo.Top + 3 * geo.RowH);
        check("a drag", fm.drag && fm.drag.To === 3, JSON.stringify(fm.drag));
        fm.Grid1_MouseUp(20, geo.Top + 3 * geo.RowH, 1, false, false);
        eq("dropped between New York and Kathmandu", this.ids(fm), [TOKYO, NY, BA, KTM].join());
        eq("a drag is not a park", fm.parked, false);

        /* Removing. */
        fm.Grid1_MouseDown(20, rowY(3), 3, false, false);
        fm.MnuRemove.Click();
        eq("removed", this.ids(fm), [TOKYO, NY, BA].join());
        eq("the grid shrinks", fm.Grid1.Height, Timeline.Height(3));

        /* Adding. */
        fm.ActAdd.Execute();
        const dlg = fm.addDialog;
        yield 20;
        check("the list starts full", dlg.LstPlaces.Count > 300, String(dlg.LstPlaces.Count));
        /* A ListBox scrolls by itself: inside a Scroller it was given its least
         * height, two rows, in a dialog with room for twenty. */
        for (let i = 0; i < 100 && !(dlg.LstPlaces.Bounds().Height > 0); i++) yield 20;
        const listH = dlg.LstPlaces.Bounds().Height, dialogH = dlg.Bounds().Height;
        check("the list takes the dialog's room", listH > dialogH / 2,
              "list " + listH + " of a dialog " + dialogH);
        dlg.TxtSearch.Text = "kyiv";
        for (let i = 0; i < 100 && dlg.LstPlaces.Count !== 1; i++) yield 20;
        eq("one place found", dlg.LstPlaces.Count, 1);
        eq("selected", dlg.LstPlaces.Key, "Europe/Kyiv");
        check("its row reads", dlg.LstPlaces.Items[0].startsWith("Kyiv · Ukraine · "), dlg.LstPlaces.Items[0]);
        dlg.TxtLabel.Text = "Team";
        dlg.BtnAdd.Click();
        eq("added at the end", fm.rows[3] && fm.rows[3].Id + ":" + fm.rows[3].Label, "Europe/Kyiv:Team");
        eq("and saved", Settings.Get("zones", []).length, 4);

        fm.ActAdd.Execute();
        const again = fm.addDialog;
        yield 20;
        again.TxtSearch.Text = "tokyo";
        for (let i = 0; i < 100 && again.LstPlaces.Count !== 0; i++) yield 20;
        eq("a zone already shown is not offered", again.LstPlaces.Count, 0);
        eq("nothing to add", again.BtnAdd.Enabled, false);
        again.BtnCancel.Click();

        /* The choices. */
        fm.MnuClock24.Click();
        eq("a 12-hour clock", fm.state.Clock24, false);
        eq("kept", Settings.Get("clock24", true), false);
        fm.Grid1_MouseDown(x, rowY(0), 1, false, false);
        fm.Grid1_MouseUp(x, rowY(0), 1, false, false);
        check("the bar on a 12-hour clock", fm.LblParked.Text.includes(" PM in Tokyo") || fm.LblParked.Text.includes(" AM in Tokyo"),
            fm.LblParked.Text);
        fm.MnuPills.Click();
        eq("no badges", Settings.Get("pills", true), false);
        fm.MnuDaylight.Click();
        eq("no shading", Settings.Get("daylight", true), false);
        fm.MnuClock24.Click();
        fm.MnuPills.Click();
        fm.MnuDaylight.Click();
        fm.Clock_Tick();
        check("a tick moves now", fm.now >= Date.now() - 1000);

        if (Environment.Get("HOURS_KEEP")) {
            yield 50;
            fm.Grid1.Save(Environment.Get("HOURS_KEEP") + "/ui-grid.png");
        }

        /* The day New York's clocks go back is 25 hours, and with New York as
         * the reference every row gets 25 columns. */
        const nyRow = fm.rows.findIndex((r) => r.Id === NY);
        fm.Grid1_MouseDown(20, rowY(nyRow), 3, false, false);
        fm.MnuReference.Click();
        fm.ActDiscard.Execute();
        fm.goTo("2026-11-01");
        eq("the fall-back day is 25 hours", fm.hours, 25);
        const g25 = fm.geometry();
        eq("and the grid has 25 columns", g25.Hours, 25);
        fm.Grid1_MouseMove(g25.StripX + g25.StripW - 2, rowY(0));
        check("the pointer reaches the 25th hour", fm.cursor >= fm.start + 24 * HOUR,
              String((fm.cursor - fm.start) / HOUR));
        fm.Grid1_MouseDown(g25.StripX + g25.StripW - 2, rowY(0), 1, false, false);
        fm.Grid1_MouseUp(g25.StripX + g25.StripW - 2, rowY(0), 1, false, false);
        fm.Grid1_KeyPress("Right");
        eq("the keyboard stops at the last quarter of it", fm.cursor, fm.start + 25 * HOUR - 15 * MINUTE);
        fm.goTo("2026-11-02");
        eq("the next day is 24 again", fm.hours, 24);
        fm.ActToday.Execute();

        /* An empty window. */
        while (fm.rows.length) {
            fm.Grid1_MouseDown(20, rowY(0), 3, false, false);
            fm.MnuRemove.Click();
        }
        eq("empty", Settings.Get("zones", null).length, 0);
        eq("the grid keeps a row's height", fm.Grid1.Height, Timeline.Height(0));
        eq("it says so", fm.Grid1.AccessibleDescription, "No time zones yet");
        fm.ActCopy.Execute();
        fm.ActEvent.Execute();
        yield 20;
        fm.Close();
    }
}
