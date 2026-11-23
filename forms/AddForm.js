"use strict";
/*
 * AddForm: find a zone and add it, with a label if the person wants one.
 *
 * The list is `Places.Search` over what is typed, each row the city, the
 * country and what its clock reads now -- the answer to "is that the one I
 * mean" is usually the time -- and the zones already in the window are left
 * out. Enter in either field presses Add (`ActivatesDefault`), which takes the
 * selected row; the first one is selected after every search, so typing a city
 * and pressing Enter is the whole gesture.
 */

class AddForm extends Form {

    /** Opens the dialog. `taken` are the ids already shown, `now` the instant
     *  whose readings the rows show, and `onAdd(id, label)` the answer. */
    static Ask(taken, now, h24, onAdd) {
        const dlg = new AddForm();
        dlg.taken = new Set(taken);
        dlg.now = now;
        dlg.h24 = h24;
        dlg.onAdd = onAdd;
        dlg.Show();
        dlg.fill();
        dlg.TxtSearch.SetFocus();
        return dlg;
    }

    /** One row of the list. */
    static Line(place, now, h24) {
        const at = Zone.At(place.Id, now);
        const time = Readings.Clock(Readings.Hhmm(place.Id, now), h24) + " " + at.Abbreviation;
        return [place.City, place.CountryName, time].filter((s) => s).join(" · ");
    }

    fill() {
        const found = Places.Search(this.TxtSearch.Text, this.now, 1000)
            .filter((p) => !this.taken.has(p.Id));
        this.LstPlaces.Clear();
        for (const p of found) this.LstPlaces.Add(AddForm.Line(p, this.now, this.h24), p.Id);
        if (found.length) this.LstPlaces.Index = 0;
        this.BtnAdd.Enabled = found.length > 0;
    }

    TxtSearch_Change() { this.fill(); }

    LstPlaces_Activate() { this.BtnAdd_Click(); }

    BtnAdd_Click() {
        const id = this.LstPlaces.Key;
        if (!id) return;
        const label = this.TxtLabel.Text.trim();
        this.Close();
        if (this.onAdd) this.onAdd(id, label);
    }

    BtnCancel_Click() { this.Close(); }
}
