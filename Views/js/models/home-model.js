/**
 * js/models/home-model.js — Data layer for the public home testimonials.
 * Performs ONLY GET /api/comentarios through the api.js transport.
 * DOM-free by contract: no markup access, no rendering, no event listeners.
 */
(function (global) {
    'use strict';

    var App = global.App = global.App || {};
    var Home = App.Home = App.Home || {};

    /**
     * Loads the public comments list (public endpoint: no token required).
     * @returns {Promise<Array>} array | payload.data | []
     */
    function obtenerComentarios() {
        return global.API.get('/api/comentarios?limit=8&offset=0').then(function (json) {
            var payload = global.API.datos(json);
            // Tolerant to both shapes: {data, meta} or data already an array.
            return Array.isArray(payload) ? payload : (payload && payload.data) || [];
        });
    }

    Home.Model = {
        obtenerComentarios: obtenerComentarios
    };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
