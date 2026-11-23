"use strict";
/*
 * Places: the zones a person can pick, and the words to find one by.
 *
 * `Zone.List()` is every zone that is a place (zone.tab and zone1970.tab, about
 * four hundred), and `Zone.Info` says where each one is. A place's name is the
 * last part of its id with the underscores as spaces -- "Buenos Aires" from
 * America/Argentina/Buenos_Aires -- because that is the city the database
 * names the zone after; the country is the table's English name, a word to
 * search by and not a translation. UTC is added at the end: it is no place,
 * but it is the zone people most often want beside their own.
 *
 * A search is every word of the query found in one of the place's words --
 * the city, the country's name or code, the id, the table's comment, or the
 * abbreviation in use now -- with accents folded by `Locale.Matches`, so
 * "sao" finds São Paulo and "jst" finds Tokyo. Cities that start with the
 * query come first.
 */

const UNDERSCORE = /_/g;

export class Places {

    /** The city a zone is named after: the last part of its id. */
    static City(id) {
        const parts = String(id).split("/");
        return parts[parts.length - 1].replace(UNDERSCORE, " ");
    }

    /** `{ Id, City, Country, CountryName, Comment, Lat, Lon }` for one zone,
     *  or with no country and null coordinates for one that is no place. */
    static Describe(id) {
        const info = Zone.Info(id);
        return {
            Id: id,
            City: Places.City(id),
            Country: info ? info.Country : "",
            CountryName: info ? info.CountryName : "",
            Comment: info ? info.Comment : "",
            Lat: info ? info.Latitude : null,
            Lon: info ? info.Longitude : null,
        };
    }

    /** Whether the machine's database has the zone. */
    static Known(id) {
        try { Zone.At(id, 0); return true; }
        catch (e) { return false; }
    }

    /** Every place, described, sorted by city in the reader's order. Read once. */
    static All() {
        if (!Places.cache) {
            const all = Zone.List().map((id) => Places.Describe(id));
            all.sort((a, b) => Locale.Compare(a.City, b.City) || Locale.Compare(a.Id, b.Id));
            if (Places.Known("UTC")) all.push(Places.Describe("UTC"));
            Places.cache = all;
        }
        return Places.cache;
    }

    /** The places a query finds, at the instant `when` (for the abbreviation),
     *  at most `limit` of them. An empty query finds every place. */
    static Search(query, when, limit) {
        const words = String(query || "").trim().split(/\s+/).filter((w) => w);
        const max = limit || 200;
        const first = [], rest = [];
        for (const p of Places.All()) {
            if (words.length) {
                const abbr = Zone.At(p.Id, when).Abbreviation;
                const fields = [p.City, p.CountryName, p.Country, p.Id, p.Comment, abbr];
                if (!words.every((w) => fields.some((f) => f && Locale.Matches(f, w)))) continue;
                if (Locale.Matches(p.City.slice(0, words[0].length), words[0])) { first.push(p); continue; }
            }
            rest.push(p);
        }
        return first.concat(rest).slice(0, max);
    }
}

Places.cache = null;
