"use strict";
/*
 * Share: a parked instant handed to someone else -- as text for a chat, or as
 * an invitation for a calendar.
 *
 * The text is one line per row, aligned in columns for a monospace chat, the
 * time in each row's own clock and its abbreviation, and the day in brackets
 * on any row that is not on the reference's day: "03:00 JST [mié 25]" is the
 * "tomorrow" nobody should have to work out.
 *
 * The invitation is an iCalendar file (RFC 5545) with one 30-minute event
 * timed in UTC, so every calendar puts it at the same instant whatever zone it
 * is set to, and the same comparison as its description. Lines end in CRLF and
 * are folded at 75 octets, counting UTF-8 bytes, as the format requires.
 */

const ICS_ESCAPE = /[\\;,\n]/g;

function rowName(row) {
    return row.Label ? Locale.Text("{0} ({1})", row.Label, Places.City(row.Id)) : Places.City(row.Id);
}

function utcStamp(ms) {
    /* "2026-11-24T18:00:00.000Z" -> "20261124T180000Z" */
    const iso = new Date(ms).toISOString();
    return iso.slice(0, 4) + iso.slice(5, 7) + iso.slice(8, 13) + iso.slice(14, 16) + iso.slice(17, 19) + "Z";
}

function octets(ch) {
    const c = ch.codePointAt(0);
    return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
}

export class Share {

    /** The comparison as text: a heading, then one aligned line per row. */
    static Text(rows, referenceId, ms, h24) {
        const refDay = Zone.Day(referenceId, ms);
        const heading = Locale.Text("{0}, {1} in {2}", Readings.LongDay(refDay),
            Readings.Clock(Readings.Hhmm(referenceId, ms), h24), Places.City(referenceId));
        const names = rows.map(rowName);
        const times = rows.map((r) => Readings.Clock(Readings.Hhmm(r.Id, ms), h24));
        const abbrs = rows.map((r) => Zone.At(r.Id, ms).Abbreviation);
        const wn = Math.max(0, ...names.map((s) => s.length));
        const wt = Math.max(0, ...times.map((s) => s.length));
        const wa = Math.max(0, ...abbrs.map((s) => s.length));
        const lines = [heading, ""];
        rows.forEach((r, i) => {
            const day = Zone.Day(r.Id, ms);
            let line = names[i].padEnd(wn) + "  " + times[i].padStart(wt) + "  " + abbrs[i].padEnd(wa);
            if (day !== refDay) line += "  [" + Readings.ShortDay(day) + "]";
            lines.push(line.trimEnd());
        });
        return lines.join("\n");
    }

    /** An iCalendar file with one 30-minute event at `ms`. `now` stamps it. */
    static Ics(rows, referenceId, ms, h24, now) {
        const esc = (s) => s.replace(ICS_ESCAPE, (c) => c === "\n" ? "\\n" : "\\" + c);
        const uid = ms + "-" + Math.floor(Math.random() * 1e9).toString(36) + "@hours.getbintana";
        const lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//getbintana//Hours//EN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            "UID:" + uid,
            "DTSTAMP:" + utcStamp(now),
            "DTSTART:" + utcStamp(ms),
            "DTEND:" + utcStamp(ms + 30 * 60000),
            "SUMMARY:" + esc(Locale.Text("Meeting")),
            "DESCRIPTION:" + esc(Share.Text(rows, referenceId, ms, h24)),
            "END:VEVENT",
            "END:VCALENDAR",
        ];
        return lines.map(Share.Fold).join("\r\n") + "\r\n";
    }

    /** One content line folded at 75 octets: CRLF and a space before each
     *  continuation, never inside a character. */
    static Fold(line) {
        let out = "", used = 0;
        for (const ch of line) {
            const n = octets(ch);
            if (used + n > 75) { out += "\r\n "; used = 1; }
            out += ch;
            used += n;
        }
        return out;
    }
}
