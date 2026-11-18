/**
 * Vehicle make: a SUGGESTION list with an escape hatch.
 *
 * WHY A SHARED MODULE
 * The same select appears in three forms (admin vehicle modal, customer
 * vehicle registration, customer vehicle edit) and in two different pages
 * (`admin.html` and `citas.html`). Duplicating the "reveal the free-text
 * input when 'Otra marca' is picked" logic three times is how the three
 * copies drift apart, so it lives here once.
 *
 * THE CONTRACT
 *   - The `<select>` holds the known makes plus a final "Otra marca..." entry.
 *   - Picking that entry REVEALS a text input; the owner then types the make.
 *   - Picking a known make HIDES the input again and clears it, so a stale
 *     value can never be sent by accident.
 *
 * The catalog itself is NOT defined here: the `<option>`s are written in the
 * HTML (same convention as the color catalog) and this module only reacts to
 * the selection. `tests/validations/marca-catalog.test.ts` fails if the HTML
 * options and the backend catalog drift apart.
 *
 * WHY THERE IS NO DATABASE CONSTRAINT
 * Because the owner can escape the list, the make is a suggestion and not a
 * closed vocabulary. `color` has no escape hatch and IS enforced by a CHECK
 * (migration 0007); `marca` deliberately has none. What IS guaranteed is that
 * a known make always lands with its canonical spelling
 * (`canonizarMarcaVehiculo` on the backend).
 */
(function (global) {
    'use strict';

    /** Value of the "escape" option in the make select. */
    var OTRA_MARCA = 'Otra marca';

    /**
     * Wires a make select to its companion free-text input.
     *
     * @param {string|HTMLSelectElement} selectId id of the `<select>`, or the
     *                               element itself.
     * @param {string|HTMLInputElement} inputId  id of the free-text input that
     *                               appears when the escape option is chosen,
     *                               or the element itself.
     * @param {object} [opciones]
     * @param {Function} [opciones.onChange] called with the resolved make.
     */
    function conectarMarca(selectId, inputId, opciones) {
        var select = typeof selectId === 'string' ? document.getElementById(selectId) : selectId;
        var input = typeof inputId === 'string' ? document.getElementById(inputId) : inputId;
        if (!select || !input) return null;

        var cfg = opciones || {};

        function esOtra() {
            return select.value === OTRA_MARCA;
        }

        function aplicar(avisar) {
            var otra = esOtra();
            input.hidden = !otra;
            if (!otra) {
                // Clear the free text when switching back to a known make:
                // a hidden input still submits, and a stale make would
                // silently overwrite the selected one.
                input.value = '';
                input.classList.remove('is-invalid');
            }
            if (cfg.onChange && avisar) cfg.onChange(resolver());
        }

        select.addEventListener('change', function () {
            aplicar(true);
        });

        aplicar(false);

        return {
            select: select,
            input: input,
            /** The make to send: the free text when escaped, else the option. */
            resolver: resolver,
            /** True when the owner must type the make. */
            esOtra: esOtra,
            /** Re-selects an existing make when a form is opened for editing. */
            seleccionar: seleccionar,
            /** Shows or hides the input without touching the selection. */
            refrescar: function () { aplicar(false); }
        };

        function resolver() {
            if (!esOtra()) return select.value;
            return input.value.trim();
        }

        /**
         * Sets the make of an existing vehicle.
         *
         * A vehicle saved with a make that is NOT in the list (the owner used
         * the escape hatch before, or the catalog grew) must still be editable:
         * the select falls back to "Otra marca..." and the free text keeps the
         * stored value. Without this, editing such a vehicle would silently
         * rewrite its make.
         */
        function seleccionar(marca) {
            var valor = (marca || '').trim();
            var encontrada = Array.prototype.some.call(select.options, function (o) {
                return o.value === valor;
            });

            if (encontrada) {
                select.value = valor;
                input.value = '';
            } else if (valor) {
                select.value = OTRA_MARCA;
                input.value = valor;
            } else {
                select.value = '';
                input.value = '';
            }
            aplicar(false);
        }
    }

    /**
     * Wires the make select of a FORM, found by its field names.
     *
     * The reusable module (`mis-vehiculos.js`) accepts a configurable form, so
     * the ids are not known upfront: the select is `select[name="marca"]` and
     * its escape input is `input[name="marca-otra"]`.
     *
     * @param {HTMLFormElement} form
     * @param {object} [opciones] same as `conectar`.
     */
    function conectarEnForm(form, opciones) {
        if (!form) return null;
        var select = form.querySelector('select[name="marca"]');
        var input = form.querySelector('input[name="marca-otra"]');
        if (!select || !input) return null;
        return conectarMarca(select, input, opciones);
    }

    global.MarcaVehiculo = {
        OTRA_MARCA: OTRA_MARCA,
        conectar: conectarMarca,
        conectarEnForm: conectarEnForm
    };
})(window);
