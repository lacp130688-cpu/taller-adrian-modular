/**
 * js/controllers/home-controller.js — Initialization wiring for the home
 * testimonials (index.html): Model -> View only. No markup building, no
 * business logic; it reproduces the original home.js startup behavior.
 */
(function (global) {
    'use strict';

    var App = global.App = global.App || {};
    var Home = App.Home = App.Home || {};

    /** Original home.js:9-10 guard, then Model -> View wiring. */
    function init() {
        if (!global.document.getElementById('contenedor-comentarios') || typeof global.API === 'undefined') return;
        Home.Model.obtenerComentarios()
            .then(function (lista) {
                Home.View.render(lista);
            })
            .catch(function (e) {
                Home.View.error('No pudimos cargar los comentarios. ' + (e && e.message ? e.message : ''));
            });
    }

    Home.Controller = {
        init: init
    };

    // The original home.js ran its fetch on load; init() self-invokes here.
    init();
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
