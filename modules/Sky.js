"use strict";
/*
 * Sky: where the sun is over a place, which is what colours an hour as day,
 * twilight or night.
 *
 * The shading is the sun's, not a clock's: 07:00 is dark in Ushuaia in June
 * and bright in Oslo, and inside the polar circles a whole day is one or the
 * other. So each hour is asked of the sun at that instant over the zone's own
 * principal city -- the coordinates `Zone.Info` reads from zone.tab.
 *
 * The position is the low-precision almanac formula (the Astronomical
 * Almanac's, the one NOAA's calculator starts from): mean anomaly and
 * longitude, the equation of centre's two terms, the obliquity, and the
 * sidereal time. It is good to about a hundredth of a degree for centuries
 * either side of 2000, far more than a coloured cell can show. The horizon is
 * -0.833 degrees -- the sun's radius plus the refraction at the horizon, the
 * definition every almanac's sunrise uses -- and civil twilight ends at -6.
 *
 * A zone with no place (UTC, the Etc/ zones) has no sun; `Sky.Light` answers
 * by the local hour instead, so the grid is still readable.
 */

const RAD = Math.PI / 180;
const HORIZON = -0.833;
const CIVIL = -6;

export class Sky {

    /** The sun's elevation above the horizon, in degrees, seen from `lat`,
     *  `lon` (degrees, north and east positive) at the instant `ms`.
     *  @returns {number} */
    static Elevation(lat, lon, ms) {
        const d = ms / 86400000 + 2440587.5 - 2451545.0;      /* days from J2000.0 */
        const g = (357.529 + 0.98560028 * d) * RAD;            /* mean anomaly */
        const q = 280.459 + 0.98564736 * d;                    /* mean longitude */
        const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
        const e = (23.439 - 0.00000036 * d) * RAD;             /* obliquity */
        const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
        const dec = Math.asin(Math.sin(e) * Math.sin(L));
        const gmst = 18.697374558 + 24.06570982441908 * d;     /* hours */
        const ha = (gmst * 15 + lon) * RAD - ra;
        const phi = lat * RAD;
        const s = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha);
        return Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
    }

    /** "Day", "Twilight" or "Night" for a place at an instant. `place` is
     *  `{ Lat, Lon }`, or null for a zone that is no place, which is then
     *  judged by `localHour` (0-23.99): day from 7 to 19, twilight an hour
     *  either side.
     *  @returns {string} */
    static Light(place, ms, localHour) {
        if (place) {
            const el = Sky.Elevation(place.Lat, place.Lon, ms);
            return el > HORIZON ? "Day" : el > CIVIL ? "Twilight" : "Night";
        }
        if (localHour >= 7 && localHour < 19) return "Day";
        if (localHour >= 6 && localHour < 20) return "Twilight";
        return "Night";
    }

    /** Every sunrise and sunset between `from` and `to` (milliseconds), each
     *  `{ When, Rise }`, earliest first. Found by sampling every ten minutes and
     *  halving the interval where the sun crosses the horizon, to the second.
     *  @returns {{ When: number, Rise: boolean }[]} */
    static Crossings(lat, lon, from, to) {
        const step = 600000;
        const out = [];
        let t0 = from, e0 = Sky.Elevation(lat, lon, t0) - HORIZON;
        while (t0 < to) {
            const t1 = Math.min(t0 + step, to);
            const e1 = Sky.Elevation(lat, lon, t1) - HORIZON;
            if ((e0 <= 0) !== (e1 <= 0)) {
                let a = t0, b = t1, ea = e0;
                while (b - a > 1000) {
                    const m = (a + b) / 2, em = Sky.Elevation(lat, lon, m) - HORIZON;
                    if ((ea <= 0) === (em <= 0)) { a = m; ea = em; } else b = m;
                }
                out.push({ When: Math.round((a + b) / 2), Rise: e1 > 0 });
            }
            t0 = t1; e0 = e1;
        }
        return out;
    }
}
