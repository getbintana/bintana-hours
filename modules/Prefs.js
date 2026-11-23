"use strict";
/*
 * Prefs: the list of zones and the choices of the window, kept in `Settings`
 * (`~/.config/bintana/Hours/settings.json`, or the same under %APPDATA%).
 *
 * The list is `[{ Id, Label }]` in the order the person left it, and the
 * reference row is remembered by its id rather than its position, so reordering
 * cannot move it to another city. An id the machine's database does not have --
 * a list copied from a machine with newer tzdata -- is dropped on load rather
 * than refused, and so is a second copy of one zone. The first run starts with
 * the zone this machine is in.
 *
 * Every choice is written when it is made: `Settings.Set` writes the file at
 * once, and there is nothing to lose on a crash.
 */

export class Prefs {

    /** The state as the window starts with it. */
    static Load() {
        const raw = Settings.Get("zones", null);
        const zones = [];
        const seen = new Set();
        for (const z of Array.isArray(raw) ? raw : [{ Id: Zone.Local, Label: "" }]) {
            const id = z && typeof z.Id === "string" ? z.Id : "";
            if (!id || seen.has(id) || !Places.Known(id)) continue;
            seen.add(id);
            zones.push({ Id: id, Label: typeof z.Label === "string" ? z.Label : "" });
        }
        let reference = Settings.Get("reference", zones.length ? zones[0].Id : "");
        if (!seen.has(reference)) reference = zones.length ? zones[0].Id : "";
        const theme = Settings.Get("theme", "");
        return {
            Zones: zones,
            Reference: reference,
            Clock24: Settings.Get("clock24", true) !== false,
            Pills: Settings.Get("pills", true) !== false,
            Daylight: Settings.Get("daylight", true) !== false,
            Theme: theme === "light" || theme === "dark" ? theme : "",
        };
    }

    /** Writes the list and the reference. */
    static SaveZones(state) {
        Settings.Set("zones", state.Zones.map((z) => ({ Id: z.Id, Label: z.Label })));
        Settings.Set("reference", state.Reference);
    }

    /** Writes one choice: "clock24", "pills", "daylight" or "theme". */
    static SaveChoice(key, value) {
        Settings.Set(key, value);
    }
}
