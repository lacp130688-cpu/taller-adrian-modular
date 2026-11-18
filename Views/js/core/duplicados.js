/**
 * js/core/duplicados.js — Render del aviso de posibles clientes duplicados.
 *
 * Sin build system: se expone como `window.App.Duplicados` (o `module.exports`
 * en Node, para los tests). Ver js/core/format.js, que es el mismo patrón.
 *
 * El backend responde 409 con `datos.posibles_duplicados` cuando el alta de
 * un cliente se parece a uno ya cargado. Eso NO es un error: es un aviso para
 * que el administrador decida. Este módulo DIBUJA ese aviso; el aviso es texto
 * plano con los datos que devuelve la API, así que todo lo que viene del
 * servidor pasa por `escapar` antes de inyectarse en el innerHTML.
 *
 * Es un módulo PURO: no toca el DOM ni hace fetch. Devuelve el HTML y
 * js/admin.js lo mete en el modal y engancha los botones.
 */
(function (root) {
    'use strict';

    // Pure helpers live in js/core/format.js. Every page must load
    // <script src="js/core/format.js"></script> BEFORE this file: the
    // escaping is DELEGATED to it, so the escape rules have a single source
    // of truth (same pattern as js/citas-utils.js).
    var F = root.App && root.App.Format;

    /**
     * Escapa texto del servidor antes de inyectarlo en innerHTML.
     *
     * Sólo se usa cuando `App.Format` no está disponible (tests en Node sin
     * el script previo). Es idéntico a `App.Format.escapar` para &, < y >.
     */
    function escapar(texto) {
        if (texto == null) return '';
        return String(texto)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    /** Etiqueta legible de cada señal de coincidencia que devuelve la API. */
    var ETIQUETA_SENAL = {
        email_local: 'Mismo correo',
        telefono: 'Mismo teléfono',
        nombre_similar: 'Nombre parecido'
    };

    /**
     * Traduce las señales de una coincidencia a texto legible.
     * @param {string[]} senales
     * @returns {string} 'Mismo correo, Mismo teléfono' (o '—' si no hay)
     */
    function etiquetaSenales(senales) {
        if (!senales || !senales.length) return '—';
        return senales.map(function (senal) {
            return ETIQUETA_SENAL[senal] || senal;
        }).join(', ');
    }

    /**
     * Construye el aviso de posibles duplicados.
     *
     * @param {object[]} candidatos filas de `datos.posibles_duplicados`
     * @param {string} [mensaje] mensaje del backend
     * @returns {string} HTML del aviso (alert de Bootstrap con la lista y los
     *   botones "Descartar" y "Crear igual")
     */
    function panelDuplicados(candidatos, mensaje) {
        var lista = Array.isArray(candidatos) ? candidatos : [];

        var html = '<div class="alert alert-warning mb-0" role="alert">' +
            '<h6 class="alert-heading"><i class="fa fa-exclamation-triangle me-2"></i>Posibles clientes duplicados</h6>' +
            '<p class="mb-2">' + escapar(mensaje || 'Ya existe un cliente con datos similares.') + '</p>';

        if (lista.length === 0) {
            html += '<p class="mb-2">Revise los clientes ya cargados: puede ser la misma persona.</p>';
        } else {
            html += '<div class="table-responsive"><table class="table table-sm align-middle mb-2">' +
                '<thead class="table-light"><tr>' +
                '<th scope="col">Nombre</th>' +
                '<th scope="col">Correo</th>' +
                '<th scope="col">Teléfono</th>' +
                '<th scope="col">Coincidencias</th>' +
                '</tr></thead><tbody>';

            lista.forEach(function (c) {
                var fila = c || {};
                html += '<tr>' +
                    '<td>' + escapar(fila.nombre || '—') + '</td>' +
                    '<td>' + escapar(fila.email || '—') + '</td>' +
                    '<td>' + escapar(fila.telefono || '—') + '</td>' +
                    '<td>' + escapar(etiquetaSenales(fila.senales)) + '</td>' +
                    '</tr>';
            });

            html += '</tbody></table></div>' +
                '<p class="mb-2 small">Si son personas distintas, cree el cliente igual.</p>';
        }

        html += '<div class="d-flex gap-2 justify-content-end">' +
            '<button type="button" class="btn btn-sm btn-outline-secondary" data-accion="descartar-duplicados">Descartar</button>';

        // "Crear igual" sólo tiene sentido si hay candidatos que revisar: es la
        // forma de SALTEAR el aviso, y no se ofrece una salida a ciegas. (En la
        // práctica el backend siempre manda al menos uno: lanza el aviso
        // únicamente cuando encontró coincidencias.)
        if (lista.length > 0) {
            html += '<button type="button" class="btn btn-sm btn-warning" data-accion="forzar-duplicado">' +
                '<i class="fa fa-exclamation-circle me-1"></i>Crear igual</button>';
        }

        html += '</div></div>';

        return html;
    }

    var exportsObj = {
        // Con format.js cargado, `escapar` ES la función de App.Format
        // (delegación real, no una copia): el frontend tiene una sola
        // implementación del escape.
        escapar: (F && typeof F.escapar === 'function') ? F.escapar : escapar,
        etiquetaSenales: etiquetaSenales,
        panelDuplicados: panelDuplicados,
        ETIQUETA_SENAL: ETIQUETA_SENAL
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exportsObj;
    } else {
        if (typeof root.App === 'undefined') root.App = {};
        root.App.Duplicados = exportsObj;
    }
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
