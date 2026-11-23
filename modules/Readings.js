"use strict";
/*
 * Readings: what a clock says, in the words and numbers the window shows.
 *
 * Every instant here is milliseconds since 1970, and every reading of it is
 * asked of `Zone` -- never of a `Date`'s local methods, which answer for this
 * machine's zone and no other. A time of day is the `"HH:MM"` text `Zone.Time`
 * starts with, and a date the `"YYYY-MM-DD"` of `Zone.Day`, so `Locale.Date`
 * can name the weekday in the reader's language.
 *
 * The 12-hour clock is written here rather than asked of the desktop: there is
 * no `Intl`, and a person who chose it in the window wants it whatever the
 * desktop's own pattern says.
 */

export const MINUTE = 60000;
export const HOUR = 3600000;
const MINUS = "−";

function pad(n) { return (n < 10 ? "0" : "") + n; }

export class Readings {

    /** `"HH:MM"` in zone `id` at the instant `ms`. */
    static Hhmm(id, ms) {
        return Zone.Time(id, ms).slice(0, 5);
    }

    /** A time of day for a person: `"15:04"`, or `"3:04 PM"` on a 12-hour
     *  clock. */
    static Clock(hhmm, h24) {
        if (h24) return hhmm;
        const h = Number(hhmm.slice(0, 2)), m = hhmm.slice(3, 5);
        const twelve = h % 12 === 0 ? 12 : h % 12;
        return Locale.Text("{0}:{1} {2}", twelve, m, h < 12 ? Locale.Context("clock", "AM") : Locale.Context("clock", "PM"));
    }

    /** The label of one hour of the strip: `"15"`, `"15:45"` where the zone
     *  is not on the hour, and `"3p"`, `"3:45p"` on a 12-hour clock. */
    static HourMark(hhmm, h24) {
        const h = Number(hhmm.slice(0, 2)), m = hhmm.slice(3, 5);
        const minutes = m === "00" ? "" : ":" + m;
        if (h24) return String(h) + minutes;
        const twelve = h % 12 === 0 ? 12 : h % 12;
        return String(twelve) + minutes + (h < 12 ? Locale.Context("hour mark", "a") : Locale.Context("hour mark", "p"));
    }

    /** A day in a few letters, for a flag: `"mié 25"` on a Spanish desktop. */
    static ShortDay(day) {
        return Locale.Text("{0} {1}", Locale.Date(day, "Weekday").slice(0, 3), Number(day.slice(8, 10)));
    }

    /** A day in words: the weekday and the desktop's own date pattern. */
    static LongDay(day) {
        return Locale.Text("{0} {1}", Locale.Date(day, "Weekday"), Locale.Date(day, "Date"));
    }

    /** How far a zone is from another, in minutes, as a badge: `"+3 h"`,
     *  `"−2:30 h"`, or the same time. */
    static Offset(minutes) {
        if (minutes === 0) return Locale.Text("same time");
        const sign = minutes > 0 ? "+" : MINUS, a = Math.abs(minutes);
        const h = Math.floor(a / 60), m = a % 60;
        return m ? Locale.Text("{0}{1}:{2} h", sign, h, pad(m)) : Locale.Text("{0}{1} h", sign, h);
    }

    /** A length of time in words: "1 hour", "30 minutes", "1 hour 30 minutes". */
    static Duration(minutes) {
        const h = Math.floor(minutes / 60), m = minutes % 60;
        const hours = Locale.Plural("{0} hour", "{0} hours", h, h);
        const mins = Locale.Plural("{0} minute", "{0} minutes", m, m);
        if (h && m) return Locale.Text("{0} {1}", hours, mins);
        return h ? hours : mins;
    }

    /** The first time the clocks in `id` move in `[from, to)`:
     *  `{ When, Before, After, Minutes }`, `Minutes` how far they move (positive
     *  forward), or null when they do not move in it. */
    static Change(id, from, to) {
        const next = Zone.Next(id, new Date(from - 1));
        if (!next || next.When.getTime() >= to) return null;
        return {
            When: next.When.getTime(),
            Before: next.Before,
            After: next.After,
            Minutes: next.After.Offset - next.Before.Offset,
        };
    }

    /** The wall clock the change happens at, as the clock before it reads it:
     *  02:00 for New York's both ways, not the 01:59:59 a second before. */
    static ChangeTime(id, change) {
        const before = Time.Seconds(Zone.Time(id, change.When - 1000)) + 1;
        const s = before % 86400;
        return pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s / 60) % 60);
    }

    /** The sentence a row says when its clocks move inside the window. */
    static ChangeSentence(city, id, change, h24) {
        const day = Zone.Day(id, change.When - 1000);
        const at = Readings.Clock(Readings.ChangeTime(id, change), h24);
        const how = Readings.Duration(Math.abs(change.Minutes));
        const weekday = Locale.Date(day, "Weekday");
        const names = change.Before.Abbreviation + " → " + change.After.Abbreviation;
        return change.Minutes > 0
            ? Locale.Text("Clocks in {0} go forward {1} on {2} at {3} ({4})", city, how, weekday, at, names)
            : Locale.Text("Clocks in {0} go back {1} on {2} at {3} ({4})", city, how, weekday, at, names);
    }

    /** Sunrise and sunset, as a line: "Sunrise 06:12 · Sunset 19:48", in the
     *  zone's own clock. `crossings` are `Sky.Crossings`'s. */
    static SunLine(id, crossings, h24) {
        const rise = crossings.find((c) => c.Rise), set = crossings.find((c) => !c.Rise);
        const parts = [];
        if (rise) parts.push(Locale.Text("Sunrise {0}", Readings.Clock(Readings.Hhmm(id, rise.When), h24)));
        if (set) parts.push(Locale.Text("Sunset {0}", Readings.Clock(Readings.Hhmm(id, set.When), h24)));
        return parts.join(" · ");
    }
}
