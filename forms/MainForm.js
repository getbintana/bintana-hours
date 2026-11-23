"use strict";
/*
 * MainForm: the window. It owns the state -- the rows, the reference, the day
 * shown, the cursor -- and hands the grid a description of it to paint
 * (`view()`); everything drawn is `Timeline`'s and everything read is `Zone`'s.
 *
 * The cursor is the instant every row is reading. With nothing chosen it is
 * now. Moving the pointer over the strips previews another instant (the line
 * is dashed, the times turn the accent colour); a click or Enter *parks* it --
 * the line goes solid, a bar names the instant, and the rows keep reading it
 * while the pointer goes elsewhere -- until Escape or the bar's close button
 * discards it. The arrows move the cursor a quarter of an hour at a time from
 * wherever it is, and a parked time moves in place.
 *
 * The day shown is the reference zone's: the grid starts at its midnight, and
 * "today" is today *there*. While the window shows today it follows the
 * clock across midnight; a day chosen on purpose stays.
 */

const THEMES = ["", "light", "dark"];
const SHORTCUT_KEYS = { Left: -1, KP_Left: -1, Right: 1, KP_Right: 1 };

class MainForm extends Form {

    Form_Open() {
        this.state = Prefs.Load();
        this.rows = this.state.Zones.map((z) => MainForm.Row(z.Id, z.Label));
        this.day = null;            /* null: today, following the clock */
        this.cursor = null;         /* the instant read, or null for now */
        this.parked = false;
        this.hover = -1;
        this.press = null;          /* a press on a name, which may become a drag */
        this.drag = null;
        this.menuRow = -1;
        this.focused = false;
        this.now = Date.now();
        this.statusTimer = null;

        Application.Theme = this.state.Theme;
        this.MnuClock24.Value = this.state.Clock24;
        this.MnuPills.Value = this.state.Pills;
        this.MnuDaylight.Value = this.state.Daylight;
        this.MnuTheme.Items = [Locale.Text("Follow the System"), Locale.Text("Light"), Locale.Text("Dark")];
        this.MnuTheme.Value = THEMES.indexOf(this.state.Theme);

        this.refresh();
        this.Grid.SetFocus();
    }

    /** A row as the grid draws it. */
    static Row(id, label) {
        return { Id: id, Label: label || "", Place: Places.Describe(id) };
    }

    /* --- the state ------------------------------------------------------- */

    get refIndex() {
        const i = this.rows.findIndex((r) => r.Id === this.state.Reference);
        return i < 0 ? 0 : i;
    }

    get refId() {
        return this.rows.length ? this.rows[this.refIndex].Id : Zone.Local;
    }

    /** The reference zone's today. */
    get today() { return Zone.Day(this.refId, this.now); }

    /** The day shown. */
    get shownDay() { return this.day || this.today; }

    /** The first instant of the grid: midnight of the day shown, there. */
    get start() { return Zone.Instant(this.refId, this.shownDay).getTime(); }

    /** How many hours the grid shows: the day shown, there -- 25 the day the
     *  reference's clocks go back. */
    get hours() { return Timeline.Hours(this.refId, this.shownDay); }

    /** The instant the rows read. */
    get reading() { return this.cursor === null ? this.now : this.cursor; }

    view() {
        return {
            Rows: this.rows, Reference: this.refIndex, Start: this.start, Hours: this.hours,
            Now: this.now,
            Cursor: this.cursor, Parked: this.parked, H24: this.state.Clock24,
            Pills: this.state.Pills, Daylight: this.state.Daylight, Hover: this.hover,
            Focused: this.focused, Drag: this.drag && this.drag.Active ? this.drag : null,
        };
    }

    save() {
        this.state.Zones = this.rows.map((r) => ({ Id: r.Id, Label: r.Label }));
        if (!this.rows.some((r) => r.Id === this.state.Reference))
            this.state.Reference = this.rows.length ? this.rows[0].Id : "";
        Prefs.SaveZones(this.state);
    }

    /** Everything that follows from the state, then a repaint. */
    refresh() {
        this.Grid.Height = Timeline.Height(this.rows.length);
        const today = this.shownDay === this.today;
        this.BtnDate.Text = today ? Locale.Text("Today, {0}", Readings.LongDay(this.shownDay))
                                  : Readings.LongDay(this.shownDay);
        this.BtnToday.Visible = !today;
        this.ParkBar.Visible = this.parked;
        this.ActDiscard.Enabled = this.parked;
        if (this.parked) {
            const ms = this.cursor;
            this.LblParked.Text = Locale.Text("{0}, {1} in {2}", Readings.LongDay(Zone.Day(this.refId, ms)),
                Readings.Clock(Readings.Hhmm(this.refId, ms), this.state.Clock24),
                this.rows.length ? (this.rows[this.refIndex].Label || this.rows[this.refIndex].Place.City)
                                 : Places.City(this.refId));
        }
        this.describe();
        this.Grid.Redraw();
    }

    /** What a screen reader says the grid is showing: the comparison as text. */
    describe() {
        this.Grid.AccessibleDescription = this.rows.length
            ? Share.Text(this.rows, this.refId, this.reading, this.state.Clock24)
            : Locale.Text("No time zones yet");
    }

    /** The cursor at an instant, previewed or parked. */
    setCursor(ms, park) {
        this.cursor = ms;
        if (park) this.parked = true;
        this.refresh();
    }

    discard() {
        this.cursor = null;
        this.parked = false;
        this.refresh();
    }

    status(text) {
        this.LblStatus.Text = text;
        if (this.statusTimer) this.statusTimer.Stop();
        this.statusTimer = Timer.After(2500, () => { this.LblStatus.Text = ""; this.statusTimer = null; });
    }

    /* --- the clock ------------------------------------------------------- */

    Clock_Tick() {
        const before = this.shownDay;
        this.now = Date.now();
        if (!this.day && this.shownDay !== before) this.refresh();
        else { this.describe(); this.Grid.Redraw(); }
    }

    /* --- the grid -------------------------------------------------------- */

    Grid_Draw(p, w, h) {
        Timeline.Paint(p, w, h, this.view());
    }

    geometry() {
        return Timeline.Geometry(this.Grid.Bounds().Width, this.rows.length, this.hours);
    }

    Grid_MouseMove(x, y) {
        const geo = this.geometry(), hit = Timeline.Hit(geo, x, y);
        if (this.press && !this.drag && Math.abs(y - this.press.Y) > 6)
            this.drag = { From: this.press.Row, To: this.press.Row, Active: true };
        if (this.drag) {
            this.drag.To = Math.max(0, Math.min(this.rows.length, Math.round((y - geo.Top) / geo.RowH)));
            this.Grid.Redraw();
            return;
        }
        let changed = hit.Row !== this.hover;
        this.hover = hit.Row;
        if (!this.parked && this.rows.length) {
            const ms = hit.Area === "Strip" ? Timeline.Snap(Timeline.InstantAt(geo, this.start, x)) : null;
            if (ms !== this.cursor) { this.cursor = ms; this.describe(); changed = true; }
        }
        if (changed) this.Grid.Redraw();
    }

    Grid_MouseLeave() {
        this.hover = -1;
        if (!this.parked) this.cursor = null;
        this.describe();
        this.Grid.Redraw();
    }

    Grid_MouseDown(x, y, button) {
        this.Grid.SetFocus();
        const geo = this.geometry(), hit = Timeline.Hit(geo, x, y);
        if (button === 3) { this.menuFor(hit.Row); return; }
        if (button !== 1 || hit.Row < 0) return;
        if (hit.Area === "Name") this.press = { Row: hit.Row, Y: y };
        else this.setCursor(Timeline.Snap(Timeline.InstantAt(geo, this.start, x)), true);
    }

    Grid_MouseUp() {
        const d = this.drag;
        this.press = null;
        this.drag = null;
        if (d) this.move(d.From, d.To > d.From ? d.To - 1 : d.To);
        else this.Grid.Redraw();
    }

    Grid_MouseCancel() {
        this.press = null;
        this.drag = null;
        this.Grid.Redraw();
    }

    /** An instant held inside the day shown, to the quarter hour. */
    clampToSpan(ms) {
        return Math.max(this.start, Math.min(this.start + this.hours * HOUR - 15 * MINUTE,
                                             Timeline.Snap(ms)));
    }

    /**
     * Where the keyboard starts when nothing is chosen: now, on the day shown.
     * Today that is now itself. On another day it is the same time of day
     * there -- 10:00 now, the 24th shown: the 24th at 10:00 -- which is what
     * "this time tomorrow" means, and always a column of the grid. Starting at
     * now itself, Enter parked an instant the grid did not show and the bar
     * named a day that was not on screen, seen on Windows.
     */
    keyboardBase() {
        if (this.cursor !== null) return this.cursor;
        if (this.now >= this.start && this.now < this.start + this.hours * HOUR)
            return Timeline.Snap(this.now);
        const there = Zone.Instant(this.refId, this.shownDay, Readings.Hhmm(this.refId, this.now));
        return this.clampToSpan(there.getTime());
    }

    Grid_KeyPress(key) {
        if (key in SHORTCUT_KEYS) {
            this.setCursor(this.clampToSpan(this.keyboardBase() + SHORTCUT_KEYS[key] * 15 * MINUTE), false);
            return true;
        }
        if (key === "Return" || key === "KP_Enter" || key === "space") {
            this.setCursor(this.keyboardBase(), true);
            return true;
        }
        return false;
    }

    Grid_GotFocus() { this.focused = true; this.Grid.Redraw(); }
    Grid_LostFocus() { this.focused = false; this.Grid.Redraw(); }

    /* --- a row's menu ---------------------------------------------------- */

    menuFor(row) {
        this.menuRow = row;
        const on = row >= 0;
        this.MnuReference.Enabled = on && row !== this.refIndex;
        this.MnuLabel.Enabled = on;
        this.MnuClearLabel.Enabled = on && this.rows[row].Label !== "";
        this.MnuMoveUp.Enabled = on && row > 0;
        this.MnuMoveDown.Enabled = on && row < this.rows.length - 1;
        this.MnuRemove.Enabled = on;
    }

    MnuReference_Click() {
        this.state.Reference = this.rows[this.menuRow].Id;
        this.save();
        this.refresh();
    }

    MnuLabel_Click() {
        const row = this.rows[this.menuRow];
        AskText.Prompt(Locale.Text("A label for {0}, such as You, Family or Team", row.Place.City),
            (text) => { row.Label = text; this.save(); this.refresh(); },
            { Title: Locale.Text("Set Label"), Initial: row.Label, Accept: Locale.Text("Set") });
    }

    MnuClearLabel_Click() {
        this.rows[this.menuRow].Label = "";
        this.save();
        this.refresh();
    }

    MnuMoveUp_Click() { this.move(this.menuRow, this.menuRow - 1); }
    MnuMoveDown_Click() { this.move(this.menuRow, this.menuRow + 1); }

    MnuRemove_Click() {
        this.rows.splice(this.menuRow, 1);
        this.save();
        this.refresh();
    }

    /** Moves the row at `from` so that it ends up at `to`. */
    move(from, to) {
        if (from < 0 || from >= this.rows.length) return;
        to = Math.max(0, Math.min(this.rows.length - 1, to));
        if (to !== from) {
            const [row] = this.rows.splice(from, 1);
            this.rows.splice(to, 0, row);
            this.save();
        }
        this.refresh();
    }

    /** Adds a zone, at the end. */
    add(id, label) {
        if (this.rows.some((r) => r.Id === id)) return;
        this.rows.push(MainForm.Row(id, label));
        this.save();
        this.refresh();
    }

    /* --- the commands ---------------------------------------------------- */

    ActAdd_Execute() {
        this.addDialog = AddForm.Ask(this.rows.map((r) => r.Id), this.now, this.state.Clock24,
            (id, label) => this.add(id, label));
    }

    /** Shows another day; a parked time keeps its clock reading there. */
    goTo(day) {
        if (this.cursor !== null) {
            const hhmm = Readings.Hhmm(this.refId, this.cursor);
            this.cursor = Zone.Instant(this.refId, day, hhmm).getTime();
        }
        this.day = day === this.today ? null : day;
        this.refresh();
    }

    ActToday_Execute() {
        this.day = null;
        this.cursor = null;
        this.parked = false;
        this.refresh();
    }

    ActPrevDay_Execute() { this.goTo(Day.Add(this.shownDay, -1)); }
    ActNextDay_Execute() { this.goTo(Day.Add(this.shownDay, 1)); }

    BtnDate_Click() {
        const cal = this.calendar = Widget.New("Calendar");
        cal.Value = this.shownDay;
        cal.On("Change", () => {
            const day = cal.Value;
            Popover.Close(cal);
            if (day !== this.shownDay) this.goTo(day);
        });
        Popover.Show(cal, this.BtnDate);
    }

    BtnMenu_Click() {
        this.BtnMenu.PopupMenu(0, this.BtnMenu.Bounds().Height);
    }

    ActCopy_Execute() {
        if (!this.rows.length) return;
        Clipboard.Copy(Share.Text(this.rows, this.refId, this.reading, this.state.Clock24));
        this.status(Locale.Text("Times copied"));
    }

    ActEvent_Execute() {
        if (!this.rows.length) return;
        const ms = this.reading;
        const dir = Desktop.CacheDirectory + "/hours";
        Directory.Make(dir);
        const path = dir + "/meeting-" + new Date(ms).toISOString().slice(0, 16).replace(/[-:]/g, "") + ".ics";
        File.Save(path, Share.Ics(this.rows, this.refId, ms, this.state.Clock24, Date.now()));
        this.lastEvent = path;
        this.openUri(MainForm.FileUri(path));
        this.status(Locale.Text("Event handed to the calendar"));
    }

    /** Hands an address to the desktop; a test replaces it on the instance. */
    openUri(uri) { Desktop.OpenUri(uri); }

    /** A `file:` address for a path, on Linux and on Windows. */
    static FileUri(path) {
        let p = path.replace(/\\/g, "/");
        if (!p.startsWith("/")) p = "/" + p;
        return "file://" + encodeURI(p);
    }

    ActDiscard_Execute() { this.discard(); }

    ActQuit_Execute() { this.Close(); }

    /* --- the choices ----------------------------------------------------- */

    MnuClock24_Click(on) {
        this.state.Clock24 = on;
        Prefs.SaveChoice("clock24", on);
        this.refresh();
    }

    MnuPills_Click(on) {
        this.state.Pills = on;
        Prefs.SaveChoice("pills", on);
        this.refresh();
    }

    MnuDaylight_Click(on) {
        this.state.Daylight = on;
        Prefs.SaveChoice("daylight", on);
        this.refresh();
    }

    MnuTheme_Click(index) {
        this.state.Theme = THEMES[index] || "";
        Application.Theme = this.state.Theme;
        Prefs.SaveChoice("theme", this.state.Theme);
    }
}
