/**
 * js/views/home-view.js — Pure rendering for the "// Comentarios //" section.
 * Builds HTML strings and injects them into #contenedor-comentarios.
 * Contract: no data transport, no event listeners.
 */
(function (global) {
    'use strict';

    var App = global.App = global.App || {};
    var Home = App.Home = App.Home || {};

    // Captured at load, just like the original home.js IIFE did; the
    // controller guard runs before anything is rendered.
    var contenedor = global.document.getElementById('contenedor-comentarios');

    // Pure escaper from core/format.js (design split map: escapar -> App.Format.escapar).
    var escapar = App.Format.escapar;

    /** "2026-10-07T12:00:00Z" -> "07/10/2026" — LOCAL date helper on purpose:
     *  App.Format.fechaLegible is NOT byte-identical (regex fast-path, returns
     *  raw text on invalid input), so this view keeps the original parser. */
    function fecha(iso) {
        if (!iso) return '';
        var f = new Date(iso);
        if (isNaN(f.getTime())) return '';
        var dd = String(f.getDate()).padStart(2, '0');
        var mm = String(f.getMonth() + 1).padStart(2, '0');
        return dd + '/' + mm + '/' + f.getFullYear();
    }

    /** 5 estrellas: llenas según calificacion (1..5). */
    function estrellas(calificacion) {
        var n = Math.max(0, Math.min(5, parseInt(calificacion, 10) || 0));
        var html = '';
        for (var i = 1; i <= 5; i++) {
            html += '<i class="' + (i <= n ? 'fas' : 'far') + ' fa-star' + (i <= n ? '' : ' star-empty') + '"></i>';
        }
        return html;
    }

    /** Inicial del nombre del cliente para el avatar. */
    function inicial(nombre) {
        var limpio = (nombre || '').trim();
        return limpio ? limpio.charAt(0).toUpperCase() : '?';
    }

    function tarjeta(c, indice) {
        // delay escalonado como en los .team-item de la plantilla
        var delay = (0.1 + (indice % 4) * 0.2).toFixed(1);
        return '' +
            '<div class="col-lg-3 col-md-6 wow fadeInUp" data-wow-delay="' + delay + 's">' +
                '<div class="comment-item">' +
                    '<div class="comment-head">' +
                        '<div class="comment-avatar">' + escapar(inicial(c.nombre_cliente)) + '</div>' +
                        '<div class="comment-meta">' +
                            '<h5>' + escapar(c.nombre_cliente || 'Cliente') + '</h5>' +
                            '<div class="comment-stars">' + estrellas(c.calificacion) + '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="comment-body">' + escapar(c.comentario) + '</div>' +
                    '<span class="comment-date">' + escapar(fecha(c.created_at)) + '</span>' +
                '</div>' +
            '</div>';
    }

    function vacio() {
        return '' +
            '<div class="col-12">' +
                '<div class="comment-empty wow fadeInUp" data-wow-delay="0.1s">' +
                    '<i class="fas fa-comment-dots"></i>' +
                    'Sé el primero en comentar' +
                '</div>' +
            '</div>';
    }

    function render(lista) {
        var html = '<div class="row g-4">';
        if (!lista || lista.length === 0) {
            html += vacio();
        } else {
            for (var i = 0; i < lista.length; i++) {
                html += tarjeta(lista[i], i);
            }
        }
        html += '</div>';
        contenedor.innerHTML = html;

        // Nodes are created AFTER main-site.js initialized WOW, so apply the
        // entrance animation directly (fadeInUp). animate.css defines the
        // keyframe; without this the cards would appear without transition.
        // Verbatim from the original home.js (guarded by typeof $).
        if (typeof $ !== 'undefined') {
            $('.wow', contenedor).each(function () {
                if (this.classList) this.classList.add('animated', 'fadeInUp');
            });
        }
    }

    function error(msg) {
        contenedor.innerHTML =
            '<div class="col-12"><div class="comment-empty">' +
            '<i class="fas fa-exclamation-circle"></i>' +
            escapar(msg) +
            '</div></div>';
    }

    Home.View = {
        estrellas: estrellas,
        tarjeta: tarjeta,
        vacio: vacio,
        render: render,
        error: error
    };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
